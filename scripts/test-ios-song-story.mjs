import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import assert from 'node:assert/strict';

if (process.platform !== 'darwin') throw new Error('This check needs macOS AVFoundation and Swift.');
const keep = process.argv[2];
const work = keep ? resolve(keep) : mkdtempSync(join(tmpdir(), 'coverlane-song-story-'));
mkdirSync(work, { recursive: true });
const ff = args => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args], { maxBuffer: 32 * 1024 * 1024 });
const gray = (file, time, crop) => ff(['-ss', String(time), '-i', join(work, file), '-frames:v', '1', '-vf', `crop=${crop},scale=120:120`, '-pix_fmt', 'gray', '-f', 'rawvideo', 'pipe:1']);
const difference = (a,b) => a.reduce((sum, value, i) => sum + Math.abs(value - b[i]), 0) / a.length;
try {
  for (const name of ['cover', 'video', 'rotated', 'short-audio']) rmSync(join(work, name + '-result.mp4'), { force: true });
  for (const name of ['transparent-cover', 'transparent-video']) rmSync(join(work, name + '-result.mov'), { force: true });
  execFileSync('swiftc', ['-O', '-module-cache-path', join(work, 'ModuleCache'), 'modules/coverlane-story-video/ios/StoryVideoExporter.swift', 'modules/coverlane-story-video/ios/StoryCardVideoExporter.swift', 'tests/native/StoryCardExportCore.swift', '-o', join(work, 'check')], { stdio: ['ignore', 'inherit', 'pipe'] });
  ff(['-f','lavfi','-i','color=c=0x385982:s=1080x1920','-vf','drawbox=x=120:y=430:w=840:h=1050:color=0x101010:t=fill,drawbox=x=140:y=450:w=800:h=800:color=0x584532:t=fill,drawbox=x=160:y=1300:w=600:h=60:color=white:t=fill', '-frames:v','1', join(work,'canvas.png')]);
  const colors=['-color_primaries','bt709','-color_trc','bt709','-colorspace','bt709'];
  ff(['-f','lavfi','-i','testsrc2=size=480x720:rate=30','-t','16','-c:v','libx264','-preset','ultrafast','-pix_fmt','yuv420p',...colors,join(work,'video.mp4')]);
  ff(['-f','lavfi','-i','testsrc2=size=480x270:rate=30','-t','3','-c:v','libx264','-preset','ultrafast','-pix_fmt','yuv420p',...colors,join(work,'landscape.mp4')]);
  ff(['-display_rotation','90','-i',join(work,'landscape.mp4'),'-c','copy',join(work,'rotated.mp4')]);
  for (const [file,duration] of [['audio',16],['short',2.2]]) ff(['-f','lavfi','-i','sine=frequency=440:sample_rate=44100','-t',String(duration),'-c:a','aac',join(work,file+'.m4a')]);
  execFileSync(join(work, 'check'), [work], { stdio: 'inherit', timeout: 240000 });
  for (const name of ['cover','video','rotated','short-audio','transparent-cover','transparent-video']) {
    const file=name+'-result.'+(name.startsWith('transparent') ? 'mov' : 'mp4');
    const pcm=ff(['-i',join(work,file),'-t','1','-vn','-ac','1','-ar','8000','-f','f32le','pipe:1']);
    const samples=new Float32Array(pcm.buffer,pcm.byteOffset,pcm.byteLength/4);
    const rms=Math.sqrt(samples.reduce((s,v)=>s+v*v,0)/samples.length);
    assert.ok(rms > .05, `${name}: audible audio must survive the export`);
    let zeroCrossings=0; for(let i=1;i<samples.length;i++) if(samples[i-1] < 0 && samples[i]>=0) zeroCrossings++;
    assert.ok(Math.abs(zeroCrossings-440)<10, `${name}: must use the chosen soundtrack`);
    const diff=difference(gray(file,.5,'760:760:160:470'),gray(file,1.5,'760:760:160:470'));
    assert.ok(name.endsWith('cover') ? diff < 1 : diff > 4, `${name}: cover motion is wrong (${diff})`);
    const outside=difference(gray(file,.5,'700:120:180:1290'),gray(file,1.5,'700:120:180:1290'));
    assert.ok(outside < 1, `${name}: the card text/background must stay still`);
    console.log(`PASS ${name}: audible 440Hz soundtrack, cover frame delta ${diff.toFixed(2)}, title delta ${outside.toFixed(2)}`);
  }
  // Compare the rendered crop with FFmpeg's independently oriented source.
  const expected=ff(['-ss','0.5','-i',join(work,'rotated.mp4'),'-frames:v','1','-vf','scale=800:800:force_original_aspect_ratio=increase,crop=800:800,crop=760:760:20:20,scale=120:120','-pix_fmt','gray','-f','rawvideo','pipe:1']);
  const orientationDiff=difference(expected,gray('rotated-result.mp4',.5,'760:760:160:470'));
  assert.ok(orientationDiff < 8, `Rotated source framing differs: ${orientationDiff}`);
  console.log(`PASS rotated Reel: reference frame delta ${orientationDiff.toFixed(2)}`);
} finally { if (!keep) rmSync(work, { recursive: true, force: true }); }
