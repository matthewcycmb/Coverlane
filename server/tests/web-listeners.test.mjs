import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { webPlayerHandler } from '../../supabase/functions/web-player/handler.mjs';
import { listenReceipts, listenerHash } from '../../supabase/functions/web-player/listeners.mjs';
const visitorId='12345678-1234-4123-8123-123456789012';
const song={username:'artist',id:'song',visitorId};
const request=(route,body=song,token)=>new Request(`https://example.com/web-player/${route}`,{method:'POST',headers:token?{Authorization:`Bearer ${token}`}:{},body:JSON.stringify(body)});
function setup() {
  const calls=[]; let now=1800000000000;
  const receipts=listenReceipts('test-only-secret',()=>now);
  const handler=webPlayerHandler({receipts,
    userForToken:async token=>token==='verified'?{id:'real-account'}:null,
    getCreator:async()=>({username:'artist',tracks:[{id:'song',audio:'song.m4a',duration:30,likeCount:2000,publication:{status:'published'}}]}),
    signMedia:async()=>'/full.m4a',previewMedia:async()=>'/preview.m4a',
    recordListener:async body=>{calls.push(body);return{monthlyListeners:1,observedAt:new Date(now).toISOString()}},
    listenerCount:async username=>username==='artist'?{monthlyListeners:5,observedAt:new Date(now).toISOString()}:null,
  });
  return{handler,calls,receipts,advance:()=>{now+=3600001}};
}
test('preview and prefetch issue a receipt but do not count until playback is acknowledged',async()=>{
  const{handler,calls}=setup();
  const media=await(await handler(request('preview'))).json();assert.ok(media.receipt);assert.equal(calls.length,0);
  const r=await handler(request('listen',{...song,receipt:media.receipt,userId:'forged-account'}));
  assert.equal(r.status,200);assert.equal(calls.length,1);assert.equal(calls[0].userId,null);
  await handler(request('stream',song,'verified'));assert.equal(calls.length,1);
});
test('signed-in listens use the verified account, including a guest receipt after signup',async()=>{
  const{handler,calls,receipts}=setup();
  const body={...song,receipt:await receipts.issue(song),userId:'victim'};
  assert.equal((await handler(request('listen',body,'verified'))).status,200);
  assert.equal(calls[0].userId,'real-account');
  assert.equal((await handler(request('listen',body,'forged'))).status,401);assert.equal(calls.length,1);
});
test('missing, forged, expired, other-song and other-browser receipts cannot record listeners',async()=>{
  const{handler,calls,receipts,advance}=setup();const receipt=await receipts.issue(song);
  for(const body of [song,{...song,receipt:receipt.slice(0,-2)+'xx'},{...song,id:'other',receipt},{...song,visitorId:'22345678-1234-4123-8123-123456789012',receipt},{...song,visitorId:'invalid',receipt}])
    assert.equal((await handler(request('listen',body))).status,400);
  advance();assert.equal((await handler(request('listen',{...song,receipt}))).status,400);assert.equal(calls.length,0);
});
test('live counts are public aggregates and reading them never records a play',async()=>{
  const{handler,calls}=setup();
  const r=await handler(request('listeners',{username:'artist'}));assert.equal(r.status,200);assert.equal((await r.json()).monthlyListeners,5);
  assert.equal((await handler(request('listeners',{username:'private'}))).status,404);
  assert.equal((await handler(request('listeners',{username:'../artist'}))).status,400);assert.equal(calls.length,0);
});
test('account hashes remain compatible with the existing mobile and web counter',async()=>{
  const expected=createHash('sha256').update('secret:account-id').digest('hex');
  assert.equal(await listenerHash('secret','account-id'),expected);
  assert.notEqual(await listenerHash('secret','guest:account-id'),expected);
});
