import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createSyncClient, uploadProcessed } from '../cloud-sync-worker.mjs';
import { retainVideo, run } from '../media.mjs';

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

test('converted VP9 video uploads under the backend asset name without changing its encoded bytes',async t=>{
  const [track,directory,uploads]=await fixture(t);
  const source=path.join(directory,'source.mp4');
  await run('ffmpeg',['-v','error','-y','-f','lavfi','-i','testsrc2=s=160x96:r=24:d=0.25','-c:v','libvpx-vp9','-deadline','realtime','-cpu-used','8',source]);
  await rm(path.join(directory,track.video));
  track.video=await retainVideo({artist:{username:'artist'},code:'reel'},directory,undefined,source);
  assert.notEqual(track.video,uploads.video.file,'Conversion retains its versioned local name');
  const converted=await readFile(path.join(directory,track.video)),uploaded=[];
  await uploadProcessed(track,directory,uploads,{fetcher:async(url,options)=>{
    uploaded.push({file:path.basename(url.pathname),bytes:options.body});
    return new Response('',{status:200});
  }});
  assert.deepEqual(uploaded.map(item=>item.file),Object.values(uploads).map(upload=>upload.file));
  assert.deepEqual(uploaded.find(item=>item.file===uploads.video.file).bytes,converted);
  assert.equal(track.video,uploads.video.file,'Publication metadata uses the reserved asset name');
  const {streams}=JSON.parse(await run('ffprobe',['-v','error','-show_entries','stream=codec_type,codec_name','-of','json',path.join(directory,track.video)]));
  assert.deepEqual(streams,[{codec_name:'h264',codec_type:'video'}]);

  track.video='another-creator-reel-playback-v2.mp4';
  await assert.rejects(uploadProcessed(track,directory,uploads,{fetcher:async url=>{
    assert.ok(url.pathname.endsWith('.m4a'),'An unrelated video must never upload');
    return new Response('',{status:200});
  }}),/Processed media is incomplete/);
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

test('saved titles cut mid-emoji can reach the database without rewriting source evidence',async()=>{
  const reel={code:'Reel_1000',title:'a'.repeat(99)+'\ud83d',caption:'A complete emoji stays intact 🎸'};
  let sent;
  const rpc=createSyncClient({url:'https://test.supabase.co/functions/v1/creator-sync',token:'test',fetcher:async(_url,options)=>{
    sent=JSON.parse(options.body);return Response.json({observed:1});
  }});
  await rpc('observe',{reels:[reel]});
  assert.equal(sent.reels[0].title,'a'.repeat(99));
  assert.equal(sent.reels[0].title.isWellFormed(),true);
  assert.equal(sent.reels[0].caption,reel.caption);
  assert.equal(reel.title,'a'.repeat(99)+'\ud83d','The saved source object must remain unchanged');
});

test('ambiguous publication and lease claims are never automatically replayed',async()=>{
  for(const action of ['publish','claim','reserve']) {
    let calls=0;
    const rpc=createSyncClient({url:'https://test.supabase.co/functions/v1/creator-sync',token:'test',sleep:async()=>assert.fail('Mutation must not retry'),fetcher:async()=>{calls++;throw new TypeError('fetch failed');}});
    await assert.rejects(rpc(action),new RegExp(`Sync ${action}: fetch failed`));assert.equal(calls,1);
  }
});
