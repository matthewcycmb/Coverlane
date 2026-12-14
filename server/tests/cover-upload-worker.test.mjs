import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp,readFile,rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { run } from '../media.mjs';

test('hosted worker downloads private inputs, uploads all three assets before publishing and cleans up',async()=>{
  const dir=await mkdtemp(path.join(tmpdir(),'cover-worker-test-'));
  const originalFetch=globalThis.fetch, oldUrl=process.env.COVERLANE_UPLOAD_URL, oldToken=process.env.COVERLANE_UPLOAD_WORKER_TOKEN;
  try{
    await run('ffmpeg',['-v','error','-y','-f','lavfi','-i','color=c=blue:s=80x80:d=0.5','-f','lavfi','-i','sine=duration=0.5','-c:v','libx264','-c:a','aac','-shortest',path.join(dir,'source.mp4')]);
    await run('ffmpeg',['-v','error','-y','-f','lavfi','-i','color=c=green:s=80x80','-frames:v','1',path.join(dir,'source.jpg')]);
    const video=await readFile(path.join(dir,'source.mp4')), image=await readFile(path.join(dir,'source.jpg'));
    const stored=new Map(),calls=[];let claimed=false;
    process.env.COVERLANE_UPLOAD_URL='https://upload.test/functions/v1/cover-upload';process.env.COVERLANE_UPLOAD_WORKER_TOKEN='test-worker-secret';
    globalThis.fetch=async (url,opts)=>{
      const u=new URL(url);
      if(u.pathname.includes('/worker/')){
        assert.equal(opts.headers.Authorization,'Bearer test-worker-secret');
        const op=u.pathname.split('/').pop();calls.push(op);
        if(op==='claim'){if(claimed)return Response.json(null);claimed=true;return Response.json({id:'c0080000-2222-4222-8222-000000000001',username:'alice',lease:'lease',video_bytes:video.length,image_bytes:image.length,downloads:{video:'https://upload.test/storage/v1/source/video',image:'https://upload.test/storage/v1/source/image'},uploads:Object.fromEntries(['m4a','mp4','jpg'].map(x=>[x,`https://upload.test/storage/v1/output/${x}`]))});}
        if(op==='fail')throw new Error('Worker reported failure');
        if(op==='publish'){assert.equal(stored.size,3);const body=JSON.parse(opts.body);assert.ok(body.track.duration>0);assert.ok(body.track.audio.endsWith('.m4a'));return Response.json({status:'published'});}
      }
      if(u.pathname.includes('/source/'))return new Response(u.pathname.endsWith('video')?video:image);
      if(u.pathname.includes('/output/')){const chunks=[];for await(const chunk of opts.body)chunks.push(chunk);const data=Buffer.concat(chunks);assert.equal(data.length,Number(opts.headers['Content-Length']));stored.set(u.pathname,data);return Response.json({ok:true});}
      throw new Error('Unexpected network call');
    };
    await import(`../../cloud/cover-upload/main.mjs?test=${Date.now()}`);
    assert.deepEqual(calls,['claim','publish']); assert.equal(stored.size,3);
  }finally{globalThis.fetch=originalFetch;if(oldUrl===undefined)delete process.env.COVERLANE_UPLOAD_URL;else process.env.COVERLANE_UPLOAD_URL=oldUrl;if(oldToken===undefined)delete process.env.COVERLANE_UPLOAD_WORKER_TOKEN;else process.env.COVERLANE_UPLOAD_WORKER_TOKEN=oldToken;await rm(dir,{recursive:true,force:true});}
});
