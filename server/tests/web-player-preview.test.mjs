import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { createAudioPreview } from '../../supabase/functions/web-player/preview.mjs';
// The Edge runtime resolves npm:mp4box@2.6.0. Node integration checks can point
// to the same pinned package without adding it to the native app bundle.
const module = process.env.PREVIEW_MP4BOX_MODULE;
test('AAC previews contain at most 30 seconds and decode for faststart and legacy files', { skip: !module }, async () => {
  const { createFile } = await import(module);
  const dir = mkdtempSync(join(tmpdir(), 'coverlane-preview-test-'));
  try {
    for (const [seconds, rate, channels, faststart] of [[45,44100,2,true],[18,48000,1,false],[90,48000,2,true]]) {
      const source=join(dir,'source.m4a'), output=join(dir,'preview.m4a');
      execFileSync('ffmpeg',['-v','error','-y','-f','lavfi','-i',`sine=frequency=440:duration=${seconds}`,'-ar',String(rate),'-ac',String(channels),'-c:a','aac','-b:a','160k',...(faststart?['-movflags','+faststart']:[]),source]);
      const bytes=readFileSync(source),reads=[];
      const result=await createAudioPreview(async length=>{reads.push(length);const b=bytes.subarray(0,length);return b.buffer.slice(b.byteOffset,b.byteOffset+b.length)},createFile);
      writeFileSync(output,Buffer.from(result));
      const info=JSON.parse(execFileSync('ffprobe',['-v','error','-show_entries','format=duration:stream=codec_name,channels,sample_rate','-of','json',output]));
      assert.ok(Number(info.format.duration)<=30);assert.ok(Number(info.format.duration)>=Math.min(seconds,30)-.05);
      assert.equal(info.streams[0].codec_name,'aac');assert.equal(info.streams[0].channels,channels);assert.equal(Number(info.streams[0].sample_rate),rate);
      execFileSync('ffmpeg',['-v','error','-i',output,'-f','null','-']);
      assert.ok(reads.every(n=>n<=24*1024*1024));
    }
  } finally { rmSync(dir,{recursive:true,force:true}); }
});
