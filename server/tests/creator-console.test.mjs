import test from 'node:test';
import assert from 'node:assert/strict';
import { creatorConsoleHandler } from '../../supabase/functions/creator-console/handler.mjs';
import { publicProfile, mayReadMedia } from '../../supabase/functions/songify/handler.mjs';
const denied=()=>Object.assign(new Error('No creator access'),{status:403});
const profile={username:'alice',name:'Alice',tracks:[{id:'one',title:'Song one',artwork:'one.jpg',likeCount:2000,duration:30,publication:{status:'published'}}],creatorPlaylists:[]};
function fixture() {
  let granted=true; const operations=[],uploads=[];
  const handler=creatorConsoleHandler({
    userForToken:async t=>t==='owner'?{id:'uid-owner',email:'owner@gmail.com',email_confirmed_at:'2026-12-02'}:t==='unconfirmed'?{id:'other',email:'owner@gmail.com'}:null,
    limit:async()=>true,
    access:async(uid,op,target,payload)=>{
      assert.equal(uid,'uid-owner');operations.push({op,target,payload});
      if(op==='me')return {isAdmin:false,creators:[{username:'alice',name:'Alice'}]};
      if(['grant','grants','revoke'].includes(op)||target!=='alice'||!granted)throw denied();
      if(op==='catalog')return [profile];return profile;
    },
    storage:{signMany:async files=>Object.fromEntries(files.map(f=>[f,'https://example.test/'+f])),put:async f=>uploads.push(f),remove:async()=>{}},
  });
  const request=(path,body,token='owner')=>handler(new Request('https://test/creator-console/'+path,{method:body===undefined?'GET':'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)}));
  return {request,operations,uploads,revoke:()=>{granted=false;}};
}
test('creator gateway requires a verified server identity; ignores body identity',async()=>{
  const f=fixture();
  assert.equal((await f.request('me',undefined,'invalid')).status,401);
  assert.equal((await f.request('me',undefined,'unconfirmed')).status,401);
  assert.equal((await f.request('creators/bob/profile',{name:'Stolen',biography:'',user_id:'uid-admin',email:'owner@gmail.com'})).status,403);
  assert.equal((await f.request('grants',{action:'grant',username:'alice',email:'attacker@gmail.com',isAdmin:true})).status,403);
  assert.equal((await f.request('creators/alice/delete',{confirmUsername:'alice'})).status,404);
});
test('scoped writes cannot target another creator or arbitrary image path',async()=>{
  const f=fixture();
  assert.equal((await f.request('creators/alice/profile',{name:'New name',biography:'Line one\nLine two',username:'bob'})).status,200);
  assert.equal(f.operations.find(o=>o.op==='profile').target,'alice');
  assert.equal((await f.request('creators/alice/profile',{name:'Name',biography:'',avatar:'owner-bob-private.jpg'})).status,400);
  assert.equal((await f.request('creators/alice/track-details',{trackId:'one',title:'Renamed',artwork:'owner-bob-private.jpg'})).status,400);
  assert.equal((await f.request('creators/alice/track-details',{trackId:'one',title:'Renamed',likeCount:999999})).status,200);
  assert.deepEqual(f.operations.find(o=>o.op==='track-details').payload,{trackId:'one',title:'Renamed'});
});
test('revocation invalidates the same session on the next request',async()=>{
  const f=fixture();assert.equal((await f.request('creators/alice/me')).status,200);f.revoke();assert.equal((await f.request('creators/alice/profile',{name:'Name',biography:''})).status,403);
});
test('owner edits appear publicly without exposing private tracks or access data',()=>{
  const p={...profile,overrides:{name:'Edited',playlistName:'My favorites',playlistCover:'owner-alice-cover.jpg'},trackEdits:{one:{title:'New song',artwork:'owner-alice-song.jpg'}},creatorPlaylists:[{id:'p',name:'P',cover:'owner-alice-list.jpg',trackIds:['one']}]};
  const result=publicProfile(p);assert.equal(result.tracks[0].title,'New song');assert.equal(result.name,'Edited');assert.equal(result.trackEdits,undefined);
  for(const file of ['owner-alice-cover.jpg','owner-alice-song.jpg','owner-alice-list.jpg'])assert.equal(mayReadMedia([p],file),true);
  const hidden={...p,tracks:profile.tracks.map(t=>({...t,publication:{status:'hidden'}}))};assert.equal(mayReadMedia([hidden],'owner-alice-song.jpg'),false);
});
