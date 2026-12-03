import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, copyFile, rm, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { extractTrack, run } from '../media.mjs';

test('public Reels with separate audio and video produce playable audio, silent video, and upright square art', async t => {
  const dir = await mkdtemp(path.join(tmpdir(),'coverlane-separate-audio-')); t.after(() => rm(dir,{recursive:true,force:true}));
  const video = path.join(dir,'source.mp4'), audio = path.join(dir,'source.m4a');
  await run('ffmpeg',['-v','error','-nostdin','-y','-f','lavfi','-i','color=c=blue:s=160x240:r=15','-t','0.4','-c:v','libx264','-pix_fmt','yuv420p',video]);
  await run('ffmpeg',['-v','error','-nostdin','-y','-f','lavfi','-i','anullsrc=r=44100:cl=stereo','-t','0.4','-c:a','aac',audio]);
  const media = { code:'SplitAudio1',title:'QA',likeCount:1000,artist:{username:'qa'},videoUrl:'https://scontent.cdninstagram.com/v.mp4',audioUrl:'https://scontent.cdninstagram.com/a.mp4' };
  let audioDownloads=0;
  const result = await extractTrack(media,dir,undefined,{downloadVideo:(_url,file)=>copyFile(video,file),downloadAudio:(_url,file)=>{audioDownloads++;return copyFile(audio,file);}});
  assert.equal(audioDownloads,1); assert.ok(result.duration>0);
  for (const [kind,type] of [['audio','audio'],['video','video']]) {
    const data=JSON.parse(await run('ffprobe',['-v','error','-show_entries','stream=codec_type','-of','json',path.join(dir,result[kind])]));
    assert.deepEqual(data.streams.map(s=>s.codec_type),[type]);
  }
  const art=JSON.parse(await run('ffprobe',['-v','error','-show_entries','stream=width,height','-of','json',path.join(dir,result.artwork)]));
  assert.equal(art.streams[0].width,600); assert.equal(art.streams[0].height,600);
  assert.ok(!(await readdir(dir)).some(file=>file.endsWith('.tmp')||file.includes('.pending')));
  await assert.rejects(extractTrack({...media,code:'NoAudio12',audioUrl:null},dir,undefined,{downloadVideo:(_url,file)=>copyFile(video,file)}),/ffmpeg/);
});
