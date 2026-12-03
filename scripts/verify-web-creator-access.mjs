// Live verification uses isolated private creators and disposable accounts.
// Never logs credentials; all users, grants, uploads, fixtures and audit rows are removed.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {createClient} from '@supabase/supabase-js';
const {supabaseUrl:base,supabaseKey:anon}=JSON.parse(readFileSync('src/lib/auth-config.json'));
const service=JSON.parse(readFileSync('.data/private/songify-supabase-keys.json')).find(k=>k.name==='service_role').api_key;
const root=createClient(base,service,{auth:{persistSession:false,autoRefreshToken:false}});
const tag=Date.now().toString(36),a=`qa_studio_a_${tag}`,b=`qa_studio_b_${tag}`,users=[],files=[],checks=[];
const email=role=>`coverlane-studio-${tag}-${role}@example.invalid`;
function check(name,ok){assert.ok(ok,name);checks.push(name);console.log('PASS '+name);}
async function user(role){const password=randomBytes(24).toString('base64url')+'aA1!';const result=await root.auth.admin.createUser({email:email(role),password,email_confirm:true});if(result.error)throw result.error;const u={id:result.data.user.id,email:email(role)};users.push(u);const client=createClient(base,anon,{auth:{persistSession:false,autoRefreshToken:false}});const login=await client.auth.signInWithPassword({email:u.email,password});if(login.error)throw login.error;u.token=login.data.session.access_token;u.client=client;return u;}
async function api(path,u,body){const r=await fetch(`${base}/functions/v1/creator-console/${path}`,{method:body===undefined?'GET':'POST',headers:{apikey:anon,Authorization:'Bearer '+(u?.token||anon),'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(30000)});return{status:r.status,data:await r.json()};}
const p={username:a,name:'Studio QA private',reviewOnly:true,tracks:['one','two'].map(id=>({id,title:id,artwork:`${a}-${id}.jpg`,likeCount:2200,duration:35,publication:{status:'published'}})),creatorPlaylists:[]};
try {
  const admin=await user('admin'),other=await user('other');
  let r=await root.from('cl_creator_admins').insert({user_id:admin.id});if(r.error)throw r.error;
  r=await root.from('sf_creators').insert([{username:a,data:p},{username:b,data:{...p,username:b}}]);if(r.error)throw r.error;
  check('anonymous studio rejected',(await api('me')).status===401);
  check('non-admin cannot grant themselves access',(await api('grants',other,{action:'grant',username:a,email:other.email,isAdmin:true})).status===403);
  check('pending email grant created',(await api('grants',admin,{action:'grant',username:a,email:email('owner').toUpperCase()})).status===200);
  const owner=await user('owner');
  r=await api('me',owner);check('verified signup claims only assigned creator',r.status===200&&r.data.creators.length===1&&r.data.creators[0].username===a&&!r.data.isAdmin);
  check('another signed-in user cannot read editor',(await api(`creators/${a}/me`,other)).status===403);
  check('body identity cannot impersonate an owner',(await api(`creators/${a}/profile`,other,{name:'Stolen',biography:'',user_id:owner.id,email:owner.email})).status===403);
  check('cross-creator URL rejected',(await api(`creators/${b}/profile`,owner,{name:'Stolen',biography:''})).status===403);
  const image=readFileSync('website/assets/coverlane-mark.png').toString('base64');
  r=await api(`creators/${a}/photo`,owner,{base64:image});check('owner image upload succeeds',r.status===200&&r.data.file.startsWith(`owner-${a}-`));files.push(r.data.file);const photo=r.data.file;
  const preview=await fetch(r.data.artwork[photo]);check('private image preview is valid',preview.ok&&(await preview.arrayBuffer()).byteLength>100);
  check('foreign image rejected',(await api(`creators/${a}/profile`,owner,{name:'Edited',biography:'',avatar:`owner-${b}-private.jpg`})).status===400);
  r=await api(`creators/${a}/profile`,owner,{name:'Edited studio artist',biography:'Line one\nLine two',avatar:photo,banner:photo,playlistCover:photo,playlistName:'Owner favorites'});
  check('profile fields and newline bio saved',r.status===200&&r.data.biography==='Line one\nLine two'&&r.data.playlistName==='Owner favorites'&&r.data.banner===photo);
  r=await api(`creators/${a}/track-details`,owner,{trackId:'one',title:'Edited song',artwork:photo,likeCount:999999});
  check('song title/artwork saved without changing verified counts',r.status===200&&r.data.tracks[0].title==='Edited song'&&r.data.tracks[0].likeCount===2200);
  check('hide a song',(await api(`creators/${a}/tracks`,owner,{trackId:'one',status:'hidden'})).status===200);
  check('republish eligible song',(await api(`creators/${a}/tracks`,owner,{trackId:'one',status:'published'})).status===200);
  r=await api(`creators/${a}/playlists`,owner,{name:'Owner set',description:'A public playlist',cover:photo,trackIds:['two','one']});
  check('playlist cover, description and order saved',r.status===200&&r.data.creatorPlaylists[0].trackIds.join(',')==='two,one'&&r.data.creatorPlaylists[0].cover===photo);const listId=r.data.creatorPlaylists[0].id;
  r=await root.rpc('sf_api',{action:'import',actor:a,payload:{...p,trackEdits:{}}});if(r.error)throw r.error;
  r=await api(`creators/${a}/me`,owner);check('Instagram sync preserves profile, song and playlist edits',r.status===200&&r.data.profile.name==='Edited studio artist'&&r.data.profile.tracks[0].title==='Edited song'&&r.data.profile.creatorPlaylists[0].id===listId);
  const media=await root.rpc('sf_media_candidates',{asset:photo});if(media.error)throw media.error;check('edited artwork is found by media lookup',media.data.some(c=>c.username===a&&c.tracks.some(t=>t.artwork===photo)));
  check('review-only artwork remains private',(await fetch(`${base}/functions/v1/songify/media/${photo}`,{redirect:'manual'})).status===404);
  r=await api(`creators/${a}/playlists`,owner,{id:listId,name:'Renamed set',trackIds:['one','two']});check('playlist rename and reorder succeed',r.status===200&&r.data.creatorPlaylists[0].name==='Renamed set');
  r=await api(`creators/${a}/playlists`,owner,{id:listId,remove:true});check('delete playlist retains songs',r.status===200&&r.data.creatorPlaylists.length===0&&r.data.tracks.length===2);
  await api('grants',admin,{action:'grant',username:b,email:owner.email});r=await api('me',owner);check('one account can manage two assigned creators',r.data.creators.length===2);
  check('listener cannot read access tables',!!(await owner.client.from('cl_creator_grants').select()).error);
  check('listener cannot call privileged RPC',!!(await owner.client.rpc('cl_web_creator_access',{caller:admin.id,operation:'grant',target:a,input:{email:other.email}})).error);
  r=await api('grants',admin,{action:'revoke',username:a,email:owner.email});check('administrator revokes access',r.status===200);
  check('same login cannot edit after revocation',(await api(`creators/${a}/profile`,owner,{name:'Revoked',biography:''})).status===403);
  check('other assigned creator remains accessible',(await api(`creators/${b}/me`,owner)).status===200);
  mkdirSync('.data/creator-studio',{recursive:true});writeFileSync('.data/creator-studio/live-verification.json',JSON.stringify({at:new Date().toISOString(),checks},null,2));
} finally {
  if(files.length){const r=await root.storage.from('songify-media').remove(files);if(r.error)console.error('QA media cleanup requires retry');}
  await root.from('sf_creators').delete().in('username',[a,b]);await root.from('cl_creator_audit').delete().in('username',[a,b]);
  for(const u of users){const r=await root.auth.admin.deleteUser(u.id);if(r.error)console.error('QA user cleanup requires retry');}
  console.log('Temporary creator fixtures, grants, uploads and users cleaned up.');
}
