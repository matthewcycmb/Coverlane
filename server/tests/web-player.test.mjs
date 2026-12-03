import test from 'node:test';import assert from 'node:assert/strict';import {webPlayerHandler} from '../../supabase/functions/web-player/handler.mjs';
const published={id:'track',duration:30,audio:'artist-track.m4a',video:'artist-track.mp4',likeCount:1500,publication:{status:'published'}};
function setup(profile={tracks:[published]}){const calls=[];return {calls,handler:webPlayerHandler({userForToken:async t=>t==='valid'?{id:'listener-a'}:null,getCreator:async name=>{calls.push(['creator',name]);return profile},signMedia:async f=>{calls.push(['sign',f]);return 'https://private.example/'+f},deleteAccount:async id=>calls.push(['delete',id])})}}
const request=(token='valid',body={username:'artist',id:'track'})=>new Request('https://example.com/web-player/stream',{method:'POST',headers:{Authorization:'Bearer '+token},body:JSON.stringify(body)});
test('web playback requires a verified user before catalog or media lookup',async()=>{const {handler,calls}=setup();assert.equal((await handler(request('forged'))).status,401);assert.deepEqual(calls,[])});
test('authorized listener gets only published media, with short-lived URLs',async()=>{const {handler,calls}=setup();const response=await handler(request());assert.equal(response.status,200);assert.match((await response.json()).audio,/artist-track.m4a/);assert.equal(calls.filter(c=>c[0]==='sign').length,2)});
test('deleted profiles, review accounts, hidden tracks and subthreshold reels never stream',async()=>{for(const p of [{deleting:true,tracks:[published]},{reviewOnly:true,tracks:[published]},{tracks:[{...published,publication:{status:'hidden'}}]},{tracks:[{...published,likeCount:999}]}]){const{handler,calls}=setup(p);assert.equal((await handler(request())).status,404);assert.equal(calls.filter(c=>c[0]==='sign').length,0)}});
test('reject malformed and oversized media requests',async()=>{const{handler}=setup();assert.equal((await handler(request('valid',{username:'../other',id:'track'}))).status,400);assert.equal((await handler(request('valid',{username:'artist',id:'x'.repeat(2000)}))).status,413)});
test('account deletion is scoped to the verified listener, never an ID in the body',async()=>{const{handler,calls}=setup();const r=await handler(new Request('https://example.com/web-player/account',{method:'DELETE',headers:{Authorization:'Bearer valid'},body:JSON.stringify({id:'victim'})}));assert.equal(r.status,200);assert.deepEqual(calls,[['delete','listener-a']])});
test('guests receive only a generated preview; full streams and account deletion stay private',async()=>{
  const calls=[]; const handler=webPlayerHandler({
    userForToken:async()=>{calls.push('auth');return null},
    getCreator:async()=>({username:'artist',tracks:[published]}),
    previewMedia:async file=>{calls.push(['preview',file]);return 'https://private.example/preview-30-v1-'+file},
    signMedia:async()=>{throw Error('Must not sign the full song')},deleteAccount:async()=>{throw Error('Must not delete')},
  });
  const response=await handler(new Request('https://example.com/web-player/preview',{method:'POST',body:JSON.stringify({username:'artist',id:'track'})}));
  assert.equal(response.status,200);const body=await response.json();assert.equal(body.preview,true);assert.equal(body.video,null);assert.match(body.audio,/preview-30-v1-/);assert.deepEqual(calls,[['preview','artist-track.m4a']]);
  assert.equal((await handler(request(''))).status,401);
  assert.equal((await handler(new Request('https://example.com/web-player/account',{method:'DELETE'}))).status,401);
});
test('anonymous previews enforce publication policy and reject malformed requests',async()=>{
  for(const profile of [{deleting:true,tracks:[published]},{reviewOnly:true,tracks:[published]},{tracks:[{...published,publication:{status:'hidden'}}]},{tracks:[{...published,likeCount:999}]}]){
    const {handler,calls}=setup(profile);
    const r=await handler(new Request('https://example.com/web-player/preview',{method:'POST',body:JSON.stringify({username:'artist',id:'track'})}));
    assert.equal(r.status,404);assert.equal(calls.some(c=>c[0]==='sign'),false);
  }
  const {handler}=setup();assert.equal((await handler(new Request('https://example.com/web-player/preview'))).status,405);
  assert.equal((await handler(new Request('https://example.com/web-player/preview',{method:'POST',body:'invalid'}))).status,400);
});
