import { test, expect } from '@playwright/test';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { createAudioPreview } from '../../supabase/functions/web-player/preview.mjs';
let clip: Buffer;
const module = process.env.PREVIEW_MP4BOX_MODULE;
test.beforeAll(async () => {
  if(!module)return;
  const {createFile}=await import(module);
  const dir=mkdtempSync(join(tmpdir(),'coverlane-browser-clip-'));
  try {
    const source=join(dir,'source.m4a');
    execFileSync('ffmpeg',['-v','error','-y','-f','lavfi','-i','anullsrc=r=44100:cl=stereo','-t','45','-c:a','aac','-b:a','160k','-movflags','+faststart',source]);
    const data=readFileSync(source);
    clip=Buffer.from(await createAudioPreview(async(length:number)=>{const b=data.subarray(0,length);return b.buffer.slice(b.byteOffset,b.byteOffset+b.length)},createFile));
  } finally {rmSync(dir,{recursive:true,force:true})}
});
test('server-generated AAC has a finite 30-second duration and can seek, end and replay',async({page})=>{
  test.skip(!module,'Set PREVIEW_MP4BOX_MODULE to the pinned Edge package for real-media integration');
  await page.route('http://preview.test/**',route=>{
    if(route.request().url().endsWith('.m4a')) {
      const range=route.request().headers().range?.match(/bytes=(\d+)-(\d*)/);
      const start=range?Number(range[1]):0,end=range?.[2]?Math.min(Number(range[2]),clip.length-1):clip.length-1;
      return route.fulfill({status:range?206:200,contentType:'audio/mp4',headers:{'Accept-Ranges':'bytes',...(range?{'Content-Range':`bytes ${start}-${end}/${clip.length}`}:{})},body:clip.subarray(start,end+1)});
    }
    return route.fulfill({contentType:'text/html',body:'<button onclick="document.querySelector(\'audio\').play()">Play</button><audio muted src="/preview.m4a"></audio>'});
  });
  await page.goto('http://preview.test');
  await expect.poll(()=>page.locator('audio').evaluate(a=>a.readyState)).toBeGreaterThanOrEqual(2);
  const duration=await page.locator('audio').evaluate(a=>a.duration);
  expect(duration).toBeGreaterThan(29.8);expect(duration).toBeLessThanOrEqual(30);
  await page.getByRole('button',{name:'Play',exact:true}).click();
  await expect.poll(()=>page.locator('audio').evaluate(a=>a.currentTime)).toBeGreaterThan(0);
  await page.locator('audio').evaluate(a=>{a.currentTime=a.duration-.15});
  await expect.poll(()=>page.locator('audio').evaluate(a=>a.ended)).toBe(true);
  await page.locator('audio').evaluate(a=>{a.currentTime=0});
  await page.getByRole('button',{name:'Play',exact:true}).click();
  await expect.poll(()=>page.locator('audio').evaluate(a=>a.currentTime)).toBeGreaterThan(0);
  expect(await page.locator('audio').evaluate(a=>a.error)).toBeNull();
});
