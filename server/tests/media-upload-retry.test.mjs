import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createSyncClient, uploadProcessed } from '../cloud-sync-worker.mjs';

async function fixture(t) {
  const directory=await mkdtemp(path.join(tmpdir(),'coverlane-upload-test-'));
  t.after(()=>rm(directory,{recursive:true,force:true}));
  const track={audio:'artist-reel.m4a',video:'artist-reel.mp4',artwork:'artist-reel.jpg'};
  const uploads={};
  for(const [kind,file] of Object.entries(track)) {
    await writeFile(path.join(directory,file),kind+'-bytes');
    uploads[kind]={file,url:'https://test.supabase.co/storage/v1/object/upload/sign/songify-media/'+file};
  }
  return [track,directory,uploads];
}

test('temporary storage failures replay identical bytes and finish all three assets',async t=>{
  const args=await fixture(t),calls=[],waits=[];let videoAttempts=0;
  await uploadProcessed(...args,{sleep:async ms=>waits.push(ms),fetcher:async(url,options)=>{
    calls.push({file:path.basename(url.pathname),bytes:options.body.toString(),upsert:options.headers['x-upsert']});
    if(url.pathname.endsWith('.mp4')) {
      videoAttempts++;
      if(videoAttempts===1) return new Response('',{status:520});
      if(videoAttempts===2) throw new TypeError('fetch failed');
    }
    return new Response('',{status:200});
  }});
  assert.deepEqual(waits,[1000,2000]);
  assert.equal(calls.length,5);
  assert.deepEqual(calls.filter(c=>c.file.endsWith('.mp4')).map(c=>c.bytes),['video-bytes','video-bytes','video-bytes']);
  assert.ok(calls.every(c=>c.upsert==='true'));
  assert.equal(calls.at(-1).bytes,'artwork-bytes');
});

test('persistent server errors stop after three attempts and never advance to the next asset',async t=>{
  const args=await fixture(t);let calls=0;
  await assert.rejects(uploadProcessed(...args,{sleep:async()=>{},fetcher:async()=>{calls++;return new Response('',{status:503});}}),/503/);
  assert.equal(calls,3);
});

test('invalid credentials and cancelled jobs are not retried',async t=>{
  const args=await fixture(t);let calls=0;
  await assert.rejects(uploadProcessed(...args,{sleep:async()=>assert.fail('No retry for authorization errors'),fetcher:async()=>{calls++;return new Response('',{status:403});}}),/403/);
  assert.equal(calls,1);
  const controller=new AbortController();
  await assert.rejects(uploadProcessed(...args,{signal:controller.signal,sleep:async()=>controller.abort(),fetcher:async()=>{calls++;throw new TypeError('fetch failed');}}),{name:'AbortError'});
  assert.equal(calls,2);
});

test('upload preparation recovers temporary gateway and connection errors',async()=>{
  let calls=0;const waits=[];
  const rpc=createSyncClient({url:'https://test.supabase.co/functions/v1/creator-sync',token:'test',sleep:async ms=>waits.push(ms),fetcher:async()=>{
    calls++;
    if(calls===1) return new Response('Gateway unavailable',{status:520});
    if(calls===2) throw new TypeError('fetch failed');
    return Response.json({audio:{file:'artist-reel.m4a'}});
  }});
  assert.deepEqual(await rpc('upload',{code:'reel'}),{audio:{file:'artist-reel.m4a'}});
  assert.equal(calls,3);assert.deepEqual(waits,[1000,2000]);
});

test('ambiguous publication and lease claims are never automatically replayed',async()=>{
  for(const action of ['publish','claim','reserve']) {
    let calls=0;
    const rpc=createSyncClient({url:'https://test.supabase.co/functions/v1/creator-sync',token:'test',sleep:async()=>assert.fail('Mutation must not retry'),fetcher:async()=>{calls++;throw new TypeError('fetch failed');}});
    await assert.rejects(rpc(action),new RegExp(`Sync ${action}: fetch failed`));assert.equal(calls,1);
  }
});
