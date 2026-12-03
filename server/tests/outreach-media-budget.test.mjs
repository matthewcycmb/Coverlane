import test from 'node:test';
import assert from 'node:assert/strict';
import {DiskBudget,mediaBudget,planMedia,MiB} from '../outreach-media-budget.mjs';

test('small files reserve both video copies, source audio, and bounded AAC output',()=>{
 const p=mediaBudget(2*MiB,60);
 assert.equal(p.videoBytes,3*MiB);assert.equal(p.maximumDuration,3600);
 assert.ok(p.workingBytes>=2*p.videoBytes+25*MiB+p.maximumAudioBytes);
 assert.ok(3*p.workingBytes+256*MiB<656*MiB);
});
test('unknown/invalid sizes retain the original 100 MiB bound',()=>{
 for(const size of [undefined,null,0,-1,Infinity,110*MiB])assert.equal(mediaBudget(size,0).videoBytes,100*MiB);
});
test('long sources increase the AAC working-space reservation',()=>{
 assert.ok(mediaBudget(2*MiB,7200).workingBytes>mediaBudget(2*MiB,60).workingBytes);
});
test('failed HEAD requests safely use the maximum size',async()=>{
 const p=await planMedia({videoUrl:'https://example.invalid/video',duration:60},{fetcher:async()=>{throw Error('network unavailable')}});
 assert.equal(p.videoBytes,100*MiB);
});
test('concurrent acquisitions cannot overbook the available disk',async()=>{
 const budget=new DiskBudget({readFree:async()=>600,keepFree:100,sleep:()=>new Promise(r=>setTimeout(r,1))});
 const releaseA=await budget.acquire(300);let secondStarted=false;
 const pending=budget.acquire(300).then(release=>{secondStarted=true;return release});
 await new Promise(r=>setTimeout(r,10));assert.equal(secondStarted,false);assert.equal(budget.reserved,300);
 releaseA();const releaseB=await pending;assert.equal(secondStarted,true);assert.equal(budget.maximumActive,1);
 releaseB();releaseB();assert.equal(budget.reserved,0);assert.equal(budget.active,0);
});
test('space lost to other processes prevents another transfer',async()=>{
 const budget=new DiskBudget({readFree:async()=>250,keepFree:100});
 await assert.rejects(budget.acquire(200),/Disk safeguard/);assert.equal(budget.active,0);
});
test('waiting acquisitions stop when the import is cancelled',async()=>{
 const budget=new DiskBudget({readFree:async()=>600,keepFree:100});
 await assert.rejects(budget.acquire(200,()=>{throw Error('cancelled')}),/cancelled/);
 assert.equal(budget.reserved,0);
});
