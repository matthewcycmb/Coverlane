import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, copyFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { run } from '../media.mjs';
import { processCoverUpload } from '../cover-upload-media.mjs';

test('phone media becomes playable audio, silent H264 video and creator artwork; silent/malformed inputs fail',async()=>{
  const dir=await mkdtemp(path.join(tmpdir(),'cover-upload-test-')); const signal=AbortSignal.timeout(60000);
  try {
    await run('ffmpeg',['-v','error','-y','-f','lavfi','-i','color=c=blue:s=96x160:d=1','-f','lavfi','-i','sine=frequency=440:duration=1','-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac','-shortest',path.join(dir,'fixture.mp4')],signal);
    await run('ffmpeg',['-v','error','-y','-f','lavfi','-i','color=c=red:s=80x80','-frames:v','1',path.join(dir,'fixture.jpg')],signal);
    await copyFile(path.join(dir,'fixture.mp4'),path.join(dir,'video')); await copyFile(path.join(dir,'fixture.jpg'),path.join(dir,'image'));
    const job={id:'c0080000-2222-4222-8222-000000000001',username:'qa_cover_upload'};
    const track=await processCoverUpload(job,dir,signal);
    assert.ok(track.duration>0 && track.duration<2); assert.ok(track.bytes>0); assert.match(track.color,/^#[0-9a-f]{6}$/);
    const streams=JSON.parse(await run('ffprobe',['-v','error','-show_entries','stream=codec_type,codec_name','-of','json',path.join(dir,track.video)],signal)).streams;
    assert.equal(streams.length,1); assert.equal(streams[0].codec_name,'h264');
    // The selected red image, rather than the blue video's first frame, is retained.
    assert.ok(parseInt(track.color.slice(1,3),16)>parseInt(track.color.slice(5,7),16));
    await copyFile(path.join(dir,track.video),path.join(dir,'video'));
    await assert.rejects(processCoverUpload(job,dir,signal),/audio track/);
    await writeFile(path.join(dir,'video'),'#EXTM3U\nhttps://example.invalid/private');
    await assert.rejects(processCoverUpload(job,dir,signal),/MP4, MOV or WebM/);
  } finally { await rm(dir,{recursive:true,force:true}); }
});
