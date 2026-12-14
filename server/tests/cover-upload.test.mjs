import test from 'node:test';
import assert from 'node:assert/strict';
import { coverUploadHandler, readyNotification } from '../../supabase/functions/cover-upload/handler.mjs';
import { publicProfile, mayReadMedia } from '../../supabase/functions/songify/handler.mjs';
import { withCreatorPolicy, meetsImportMinimum } from '../../supabase/functions/_shared/catalog.mjs';
import { resumableUpload } from '../../src/lib/resumable-upload.ts';

const uuid = 'c0080000-2222-4222-8222-000000000001';
test('ready message uses requested copy and a scoped, deterministic share target', () => {
  const n = readyNotification({ token:'token', title:'Song', username:'artist', user_id:'user', upload_id:uuid });
  assert.equal(n.title,'Your cover is ready 🎶');
  assert.equal(n.body,'“Song” is live on Coverlane. Tap to share it to your Story.');
  assert.deepEqual(n.data,{type:'cover-ready',uploadId:uuid,userId:'user',username:'artist',trackId:'upload-c0080000222242228222000000000001'});
});
test('upload gateway verifies server identity and isolates worker operations', async () => {
  const calls=[]; const pending=[];
  const handler=coverUploadHandler({enabled:()=>true,isWorker:async t=>t==='worker',worker:async (op,b)=>{calls.push({op,b});return null;},assets:async()=>({}),userForToken:async t=>t==='owner'?{id:'real-owner',email_confirmed_at:'now'}:null,limit:async()=>true,user:async (uid,op,b)=>{calls.push({uid,op,b});return {};},background:p=>pending.push(p),dispatch:async()=>calls.push('dispatch'),maintenance:async()=>{}});
  const req=(route,token,body={})=>handler(new Request(`https://api.test/cover-upload/${route}`,{method:'POST',headers:{Authorization:`Bearer ${token}`},body:JSON.stringify(body)}));
  assert.equal((await req('create','bad')).status,401);
  assert.equal((await req('worker/claim','owner')).status,401);
  assert.equal((await req('create','owner',{user_id:'forged-admin'})).status,200);
  assert.equal(calls[0].uid,'real-owner');
  assert.equal((await req('worker/push-claim','worker')).status,404);
  assert.equal((await req('complete','owner')).status,200);
  await Promise.all(pending); assert.ok(calls.includes('dispatch'));
});
test('manual covers are playable without likes; imported tracks retain existing rules', () => {
  const track={id:`upload-${uuid.replaceAll('-','')}`,uploadId:uuid,creatorUsername:'artist',source:'upload',title:'Song',audio:'uploaded.m4a',video:'uploaded.mp4',artwork:'uploaded.jpg',duration:12,likeCount:null,publication:{status:'published'}};
  const p={username:'artist',tracks:[track]};
  assert.equal(publicProfile(p).tracks.length,1); assert.equal(mayReadMedia([p],'uploaded.m4a'),true);
  assert.equal(publicProfile({...p,username:'stranger'}).tracks.length,0);
  assert.equal(meetsImportMinimum({...track,uploadId:undefined}),false);
  assert.equal(meetsImportMinimum({...track,duration:601}),false);
  assert.equal(meetsImportMinimum({duration:30,likeCount:999}),false);
  assert.equal(meetsImportMinimum(withCreatorPolicy({duration:12,likeCount:null},'loo_pp10')),true);
  assert.equal(mayReadMedia([{...p,tracks:[{...track,publication:{status:'hidden'}}]}],'uploaded.m4a'),false);
});
test('resumable transfer reconciles a lost response and reads only remaining chunks', async () => {
  const endpoint='https://storage.test/storage/v1/upload/resumable'; const size=6*1024*1024+10;
  let offset=0, lost=false; const reads=[]; const progress=[]; let remembered='';
  await resumableUpload({endpoint,path:'uid/job/video',type:'video/mp4',size,signal:new AbortController().signal,headers:async()=>({Authorization:'Bearer current'}),remember:async u=>{remembered=u;},progress:p=>progress.push(p),read:async (o,n)=>{reads.push([o,n]);return new Uint8Array(n);},request:async (url,opts)=>{
    assert.equal(opts.headers.Authorization,'Bearer current');
    if(opts.method==='POST') return new Response(null,{status:201,headers:{Location:endpoint+'/abc'}});
    if(opts.method==='HEAD') return new Response(null,{headers:{'Upload-Offset':String(offset)}});
    assert.equal(Number(opts.headers['Upload-Offset']),offset); offset+=opts.body.byteLength;
    if(!lost){lost=true;throw new TypeError('Network response lost');}
    return new Response(null,{status:204,headers:{'Upload-Offset':String(offset)}});
  }});
  assert.equal(remembered,endpoint+'/abc'); assert.deepEqual(reads,[[0,6*1024*1024],[6*1024*1024,10]]); assert.equal(progress.at(-1),size);
});
test('resumable transport rejects a credential-stealing URL before any request', async () => {
  let requests=0;
  await assert.rejects(resumableUpload({endpoint:'https://storage.test/resumable',url:'https://bad.test/steal',size:5,request:async()=>{requests++;},signal:new AbortController().signal}),/Invalid upload destination/);
  assert.equal(requests,0);
});
test('session change interrupts a transfer without retrying an unauthorized write', async () => {
  let attempts=0;
  await assert.rejects(resumableUpload({endpoint:'https://storage.test/resumable',path:'u/j/video',type:'video/mp4',size:5,signal:new AbortController().signal,headers:async()=>({}),request:async()=>{attempts++;return new Response(null,{status:403});}}),/access changed/);
  assert.equal(attempts,1);
});
