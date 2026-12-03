import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mobileAccountHandler, digest, randomPin } from '../../supabase/functions/mobile-account/handler.mjs';

function fixture() {
  const calls=[], invites=new Map(), owners=new Map(); let allowed=true;
  const users={listener:{id:'listener-id',email:'owner@example.com',email_confirmed_at:'2026-01-01'},other:{id:'other-id',email:'other@example.com',email_confirmed_at:'2026-01-01'},unverified:{id:'unverified',email:'owner@example.com'}};
  const handler=mobileAccountHandler({adminToken:'developer-secret',userForToken:async token=>users[token],limit:async()=>allowed,rpc:async(action,p)=>{
    calls.push({action,p});
    if(action==='issue'){invites.set(p.recipientHash,p);return{expiresAt:'2026-12-02T00:00:00Z'}}
    if(action==='claim'){const i=invites.get(p.recipientHash);if(!i||i.codeHash!==p.codeHash)return null;invites.delete(p.recipientHash);owners.set(p.userId,i.username);return{username:i.username}}
    if(action==='session')return owners.has(p.userId)?{username:owners.get(p.userId),expiresAt:123456789}:null;
    if(action==='revoke')return{ok:true};
  }});
  return{calls,deny:()=>{allowed=false},request:async(path,token,body={})=>{const r=await handler(new Request('https://test/mobile-account/'+path,{method:'POST',headers:{authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify(body)}));return{status:r.status,data:await r.json()}}};
}
test('only the developer can issue a code; codes are 4 digits and hashes only reach storage',async()=>{
  const f=fixture();assert.equal((await f.request('issue','listener',{username:'artist',email:'owner@example.com'})).status,403);
  const issued=await f.request('issue','developer-secret',{username:'artist',email:'Owner@Example.com'});assert.equal(issued.status,200);assert.match(issued.data.code,/^\d{4}$/);
  assert.equal(f.calls[0].p.codeHash,await digest(`developer-secret:pin:owner@example.com:${issued.data.code}`));
  assert.ok(!JSON.stringify(f.calls).includes('owner@example.com'));
});
test('verified recipient can claim once; body cannot spoof a different email or user',async()=>{
  const f=fixture(),issued=await f.request('issue','developer-secret',{username:'artist',email:'owner@example.com'});
  assert.equal((await f.request('claim','unverified',{code:issued.data.code})).status,401);
  assert.equal((await f.request('claim','other',{code:issued.data.code,email:'owner@example.com',userId:'listener-id'})).status,400);
  const claim=await f.request('claim','listener',{code:issued.data.code});assert.equal(claim.status,200);assert.equal(claim.data.username,'artist');assert.match(claim.data.token,/^[a-f0-9]{64}$/);
  assert.equal((await f.request('claim','listener',{code:issued.data.code})).status,400);
  assert.equal((await f.request('session','other')).data,null);
  assert.equal((await f.request('session','listener')).data.username,'artist');
});
test('rate limits prevent database claim attempts and reject malformed PINs',async()=>{
  const f=fixture();assert.equal((await f.request('claim','listener',{code:'abcd'})).status,400);
  f.deny();assert.equal((await f.request('claim','listener',{code:'1234'})).status,429);
  assert.equal(f.calls.filter(c=>c.action==='claim').length,0);
});
test('PIN generation preserves leading zeroes and exactly four digits',()=>{
  for(let i=0;i<1000;i++)assert.match(randomPin(),/^\d{4}$/);
});
