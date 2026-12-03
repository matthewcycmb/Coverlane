import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
const {supabaseUrl,supabaseKey}=JSON.parse(readFileSync('src/lib/auth-config.json'));
const adminKey=JSON.parse(readFileSync('.data/private/songify-supabase-keys.json')).find(k=>k.name==='service_role').api_key;
const config={auth:{persistSession:false,autoRefreshToken:false}};
const admin=createClient(supabaseUrl,adminKey,config),anonymous=createClient(supabaseUrl,supabaseKey,config);
const users=[],files=[],checks=[];
const ok=(r)=>{if(r.error)throw r.error;return r.data;};
const pass=name=>{checks.push(name);console.log('PASS',name);};
try{
 for(let i=0;i<2;i++){
  const email=`covers-${Date.now()}-${i}@qa.invalid`,password=randomBytes(20).toString('hex');
  const user=ok(await admin.auth.admin.createUser({email,password,email_confirm:true})).user;
  const client=createClient(supabaseUrl,supabaseKey,config);ok(await client.auth.signInWithPassword({email,password}));users.push({user,client});
 }
 const [a,b]=users;
 const profiles=ok(await admin.from('sf_creators').select('username,data').in('username',['_aaibelll__','christianlittleguitar','harrison.saltzman']));
 const keys=profiles.flatMap(p=>p.data.tracks.filter(t=>t.likeCount>=1000&&t.audio&&(!t.publication||t.publication.status==='published')).slice(0,2).map(t=>p.username+'/'+t.id));assert.ok(keys.length>=3);
 const draft={birthday:'2000-01-01',gender:'Prefer not to say',terms_version:'2026-11-30',artists:profiles.map(p=>p.username),sounds:['guitar','remix','late','mashup'],step:'playlist-songs',playlist_draft:{name:'Cover QA',tracks:keys}};
 ok(await a.client.from('cl_onboarding').upsert({user_id:a.user.id,...draft}));
 assert.ok((await a.client.rpc('cl_prepare_first_playlist',{details:{name:'No songs',tracks:keys.slice(0,2)}})).error);
 const id=ok(await a.client.rpc('cl_prepare_first_playlist',{details:{name:'Cover QA',tracks:keys}}));
 assert.equal(ok(await a.client.rpc('cl_prepare_first_playlist',{details:{name:'Cover QA',tracks:keys}})),id);
 assert.equal(ok(await a.client.from('cl_playlists').select('id')).length,1);
 const finished=ok(await a.client.rpc('cl_complete_onboarding',{details:{birthday:draft.birthday,gender:draft.gender,name:'QA Listener',termsVersion:draft.terms_version,artists:draft.artists,sounds:draft.sounds}}));
 assert.equal(finished.playlistId,id);assert.equal(ok(await a.client.from('cl_playlists').select('id')).length,1);
 assert.deepEqual(ok(await a.client.from('cl_onboarding').select('sounds').single()).sounds.sort(),draft.sounds.sort());pass('First playlist persists, validates three songs, is idempotent, and retains all new cover preferences');
 const path=a.user.id+'/playlist-'+id+'-test.png';
 ok(await a.client.storage.from('coverlane-listeners').upload(path,Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+c7qkAAAAASUVORK5CYII=','base64'),{contentType:'image/png'}));files.push(path);
 ok(await a.client.from('cl_playlists').update({cover_path:path}).eq('id',id));
 assert.equal(ok(await a.client.rpc('cl_listener_library')).playlists[0].cover_path,path);
 assert.ok((await b.client.storage.from('coverlane-listeners').createSignedUrl(path,60)).error);
 assert.ok((await anonymous.storage.from('coverlane-listeners').createSignedUrl(path,60)).error);
 assert.equal(ok(await b.client.from('cl_playlists').select('*').eq('id',id)).length,0);
 assert.ok((await b.client.rpc('cl_share_playlist',{playlist:id})).error);
 assert.ok((await b.client.from('cl_playlists').insert({name:'Wrong cover',cover_path:path})).error);pass('Custom covers persist; another account cannot read, edit, reuse or share the private playlist/cover');
 const token=ok(await a.client.rpc('cl_share_playlist',{playlist:id}));
 const publicList=ok(await anonymous.rpc('cl_shared_playlist',{token}));assert.equal(publicList.name,'Cover QA');assert.deepEqual(publicList.track_ids,keys);assert.equal(publicList.user_id,undefined);
 const signed=ok(await anonymous.storage.from('coverlane-listeners').createSignedUrl(path,60));assert.equal((await fetch(signed.signedUrl)).status,200);
 ok(await a.client.rpc('cl_share_playlist',{playlist:id,enabled:false}));assert.equal(ok(await anonymous.rpc('cl_shared_playlist',{token})),null);assert.ok((await anonymous.storage.from('coverlane-listeners').createSignedUrl(path,60)).error);pass('Explicit sharing reveals only the selected playlist; stopping sharing revokes the link and new image access');
 const art={color:'#34547b',symbol:'heart',title:'Favorites'};ok(await a.client.from('cl_playlists').update({cover_path:null,cover_art:art}).eq('id',id));assert.deepEqual(ok(await a.client.rpc('cl_listener_library')).playlists[0].cover_art,art);pass('Designed cover artwork persists across a fresh library read');
}finally{
 if(files.length)await admin.storage.from('coverlane-listeners').remove(files);
 for(const{user}of users)await admin.auth.admin.deleteUser(user.id);
 writeFileSync('.data/personalized-home/account-checks.json',JSON.stringify({checks},null,2));
}
