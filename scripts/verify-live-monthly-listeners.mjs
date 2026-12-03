// A disposable creator/account tests the complete deployed edge + database path.
// Reuses existing audio without copying or changing it. Removes all QA rows.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {randomUUID,randomBytes,createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {createClient} from '@supabase/supabase-js';
const {supabaseUrl:base,supabaseKey:anon}=JSON.parse(readFileSync('src/lib/auth-config.json'));
const service=JSON.parse(readFileSync('.data/private/songify-supabase-keys.json')).find(k=>k.name==='service_role').api_key;
const secret=readFileSync('.data/private/songify-cloud-admin','utf8').trim();
const root=createClient(base,service,{auth:{persistSession:false,autoRefreshToken:false}});
const visitorIds=[randomUUID(),randomUUID(),randomUUID()],tag=Date.now().toString(36),username=`qa_monthly_${tag}`,checks=[];
const hash=value=>createHash('sha256').update(`${secret}:${value}`).digest('hex');
let account;
function checked(name,condition){assert.ok(condition,name);checks.push(name);console.log(`PASS ${name}`)}
async function api(route,body,token){const r=await fetch(`${base}/functions/v1/web-player/${route}`,{method:'POST',headers:{apikey:anon,'Content-Type':'application/json',...(token?{Authorization:`Bearer ${token}`}:{})},body:JSON.stringify(body),signal:AbortSignal.timeout(45000)});return{status:r.status,data:await r.json()};}
async function count(){const r=await api('listeners',{username});assert.equal(r.status,200);return r.data.monthlyListeners;}
try {
  const source=await root.from('sf_creators').select('data').eq('deleting',false).limit(20);if(source.error)throw source.error;
  const track=source.data.filter(p=>!p.data.reviewOnly).flatMap(p=>p.data.tracks||[]).find(t=>t.audio&&t.publication?.status==='published'&&t.likeCount>=1000&&t.duration>=20&&t.duration<=60);
  assert.ok(track,'Public source audio available');
  const password=randomBytes(24).toString('base64url')+'aA1!',email=`coverlane-monthly-${tag}@example.invalid`;
  const created=await root.auth.admin.createUser({email,password,email_confirm:true});if(created.error)throw created.error;account=created.data.user.id;
  const client=createClient(base,anon,{auth:{persistSession:false,autoRefreshToken:false}});
  const login=await client.auth.signInWithPassword({email,password});if(login.error)throw login.error;const token=login.data.session.access_token;
  const profile={username,name:'Temporary playback verification',tracks:[{...track,id:'song'}],creatorPlaylists:[]};
  const inserted=await root.from('sf_creators').insert({username,data:profile});if(inserted.error)throw inserted.error;
  checked('profile read does not count a listener',await count()===0);
  const a={username,id:'song',visitorId:visitorIds[0]},b={...a,visitorId:visitorIds[1]};
  const first=await api('preview',a);checked('guest preview issues a signed listen receipt',first.status===200&&!!first.data.receipt);
  checked('loading preview media does not increment listeners',await count()===0);
  checked('receipt cannot be used for another browser',(await api('listen',{...b,receipt:first.data.receipt})).status===400);
  checked('forged receipts are rejected',(await api('listen',{...a,receipt:'forged'})).status===400);
  const body={...a,receipt:first.data.receipt};
  checked('successful playback acknowledgement counts a guest',(await api('listen',body)).data.monthlyListeners===1);
  const repeated=await Promise.all(Array.from({length:6},()=>api('listen',body)));
  checked('concurrent repeat plays count only once',repeated.every(r=>r.status===200)&&await count()===1);
  const second=await api('preview',b);assert.equal(second.status,200);
  checked('another browser counts as a new listener',(await api('listen',{...b,receipt:second.data.receipt})).data.monthlyListeners===2);
  const merged=await api('listen',{...body,userId:'spoofed-identity'},token);
  checked('signup merges the guest into the verified account',merged.status===200&&merged.data.monthlyListeners===2);
  const rows=await root.from('sf_listeners').select('listener_hash').eq('username',username);if(rows.error)throw rows.error;
  checked('verified account hash matches the existing mobile counter',rows.data.some(r=>r.listener_hash===hash(account))&&!rows.data.some(r=>r.listener_hash===hash(`guest:${a.visitorId}`)));
  checked('signout or an in-flight guest request does not duplicate the listener',(await api('listen',body)).data.monthlyListeners===2);
  const c={...a,visitorId:visitorIds[2]},full=await api('stream',c,token);assert.equal(full.status,200);
  checked('signed-in playback on another browser deduplicates',(await api('listen',{...c,receipt:full.data.receipt},token)).data.monthlyListeners===2);
  checked('invalid auth cannot impersonate an account',(await api('listen',body,'invalid')).status===401);
  const expired=await root.from('sf_listeners').update({played_at:new Date(Date.now()-31*86400000).toISOString()}).eq('username',username).eq('listener_hash',hash(account));if(expired.error)throw expired.error;
  checked('listeners automatically leave the rolling 30-day window',await count()===1);
  checked('a returning listener renews their monthly activity',(await api('listen',body,token)).data.monthlyListeners===2);
  const hidden=await root.from('sf_creators').update({data:{...profile,tracks:[{...profile.tracks[0],publication:{status:'hidden'}}]}}).eq('username',username);if(hidden.error)throw hidden.error;
  checked('a receipt cannot count a song hidden since it was loaded',(await api('listen',body)).status===404);
  checked('listener identifiers cannot be read by a signed-in user',!!(await client.from('sf_listeners').select()).error);
  checked('privileged recording RPC cannot be called directly',!!(await client.rpc('cl_record_web_listener',{creator:username,song:'song',visitor_hash:hash(`guest:${a.visitorId}`)})).error);
  mkdirSync('.data/listeners',{recursive:true});writeFileSync('.data/listeners/live-verification.json',JSON.stringify({at:new Date().toISOString(),checks},null,2));
} finally {
  const removed=await root.from('sf_creators').delete().eq('username',username);
  const aliases=await root.from('cl_web_listener_aliases').delete().in('visitor_hash',visitorIds.map(id=>hash(`guest:${id}`)));
  const deleted=account?await root.auth.admin.deleteUser(account):{};
  if(removed.error||aliases.error||deleted.error)throw Error('Monthly-listener QA cleanup needs retry');
  console.log('Temporary creator, account, listener records and browser aliases removed; source media unchanged.');
}
