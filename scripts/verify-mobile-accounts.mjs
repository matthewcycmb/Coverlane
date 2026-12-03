// Opt-in live integration checks against isolated QA users and a non-public QA
// creator. No real creator ownership, public content, or playback is changed.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
const {supabaseUrl:base,supabaseKey:anon}=JSON.parse(readFileSync('src/lib/auth-config.json'));
const service=JSON.parse(readFileSync('.data/private/songify-supabase-keys.json')).find(k=>k.name==='service_role').api_key;
const admin=readFileSync('.data/private/songify-cloud-admin','utf8').trim();
const tag=Date.now().toString(36),username=`qa_mobile_${tag}`,users=[],checks=[];
const adminClient=createClient(base,service,{auth:{persistSession:false,autoRefreshToken:false}});
const client=()=>createClient(base,anon,{auth:{persistSession:false,autoRefreshToken:false}});
async function api(route,token,body={}){const r=await fetch(base+'/functions/v1/mobile-account/'+route,{method:'POST',headers:{Authorization:'Bearer '+token,apikey:anon,'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(25000)});return{status:r.status,data:await r.json()}}
function check(name,condition){assert.ok(condition,name);checks.push(name);console.log('PASS '+name)}
try{
  for(const suffix of ['owner','other']){
    const email=`coverlane-mobile-${tag}-${suffix}@example.invalid`,password=randomBytes(24).toString('base64url')+'aA1!';
    const {data,error}=await adminClient.auth.admin.createUser({email,password,email_confirm:true});if(error)throw error;
    const c=client();users.push({id:data.user.id,email,password,c});const r=await c.auth.signInWithPassword({email,password});if(r.error)throw r.error;users.at(-1).token=r.data.session.access_token;
  }
  const [owner,other]=users;
  const seed=await adminClient.from('sf_creators').insert({username,data:{username,name:'Mobile QA — private',reviewOnly:true,tracks:[],createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()}});if(seed.error)throw seed.error;
  check('anonymous code issuance blocked',(await api('issue',anon,{username,email:owner.email})).status===403);
  check('anonymous claim blocked',(await api('claim',anon,{code:'1234'})).status===401);
  const issued=await api('issue',admin,{username,email:owner.email});check('developer issues four-digit code',issued.status===200&&/^\d{4}$/.test(issued.data.code));
  check('wrong recipient cannot claim',(await api('claim',other.token,{code:issued.data.code,email:owner.email})).status===400);
  const claims=await Promise.all([api('claim',owner.token,{code:issued.data.code}),api('claim',owner.token,{code:issued.data.code})]);
  check('atomic single-use claim',claims.filter(r=>r.status===200).length===1&&claims.filter(r=>r.status===400).length===1);
  const claimed=claims.find(r=>r.status===200).data;
  const me=await fetch(base+'/functions/v1/songify/api/creator/me',{headers:{'X-Creator-Session':claimed.token},signal:AbortSignal.timeout(20000)});
  check('claimed session unlocks assigned creator',me.ok&&(await me.json()).profile.username===username);
  check('other listener has no creator session',(await api('session',other.token)).data===null);
  check('listener cannot read creator credential table',!!(await other.c.from('cl_creator_invites').select()).error);
  const upsert=await owner.c.from('cl_onboarding').upsert({user_id:owner.id,birthday:'2000-12-01',gender:'Prefer not to say',step:'artists'}).select().single();check('onboarding draft saves',!upsert.error);
  check('client cannot mark onboarding complete',!!(await owner.c.from('cl_onboarding').update({completed_at:new Date().toISOString()}).eq('user_id',owner.id)).error);
  check('other account cannot read draft',(await other.c.from('cl_onboarding').select().eq('user_id',owner.id)).data?.length===0);
  const catalog=await(await fetch(base+'/functions/v1/songify/api/library',{signal:AbortSignal.timeout(30000)})).json();const artists=catalog.playlists.slice(0,3).map(p=>p.username);
  const details={name:'Mobile QA',birthday:'2000-12-01',gender:'Prefer not to say',termsVersion:'2026-11-30',artists,sounds:['acoustic'],notificationStatus:'not-now'};
  check('under-13 rejected server-side',!!(await owner.c.rpc('cl_complete_onboarding',{details:{...details,birthday:'2020-01-01'}})).error);
  const complete=await owner.c.rpc('cl_complete_onboarding',{details});if(complete.error)throw complete.error;check('verified onboarding completes atomically',complete.data.ok);
  const again=await owner.c.rpc('cl_complete_onboarding',{details});check('completion retry is idempotent',!again.error);
  const library=await owner.c.rpc('cl_listener_library');if(library.error)throw library.error;
  check('real first mix and follows created',library.data.playlists.length===1&&library.data.playlists[0].track_ids.length>0&&library.data.follows.length===3);
  check('mix track IDs use shared catalog keys',library.data.playlists[0].track_ids.every(k=>k.includes('/')));
  const outsider=await other.c.rpc('cl_listener_library');check('libraries remain isolated',outsider.data.playlists.length===0);
  await api('revoke',admin,{username});
  const old=await fetch(base+'/functions/v1/songify/api/creator/me',{headers:{'X-Creator-Session':claimed.token}});check('revocation invalidates existing creator token',old.status===401);
  check('revocation prevents session renewal',(await api('session',owner.token)).data===null);
  const issued2=await api('issue',admin,{username,email:other.email});await adminClient.from('cl_creator_invites').update({expires_at:'2020-01-01'}).eq('username',username);
  check('expired code rejected',(await api('claim',other.token,{code:issued2.data.code})).status===400);
  const issued3=await api('issue',admin,{username,email:other.email});const wrong=issued3.data.code==='0000'?'0001':'0000';
  for(let i=0;i<5;i++)await api('claim',other.token,{code:wrong});
  check('attempt limit locks guessing',(await api('claim',other.token,{code:issued3.data.code})).status===429);
  mkdirSync('.data/mobile-auth',{recursive:true});writeFileSync('.data/mobile-auth/live-verification.json',JSON.stringify({at:new Date().toISOString(),checks},null,2));
}finally{
  await adminClient.from('sf_creators').delete().eq('username',username);
  for(const u of users){await u.c.auth.signOut();const r=await adminClient.auth.admin.deleteUser(u.id);if(r.error)console.error('QA account cleanup requires retry');}
}
