import fs from 'node:fs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {parseProfile} from './domain.mjs';

export function validateBrowserAudit(audit,username,{evidenceRoot='.data/outreach'}={}){
 assert.equal(parseProfile(username),username);
 assert.equal(audit.username,username);assert.equal(audit.kind,'public-browser-reels');
 assert.equal(audit.complete,true);assert.equal(audit.profile?.complete,true);
 assert.ok(Array.isArray(audit.reels)&&Array.isArray(audit.profile.codes)&&Array.isArray(audit.errors));
 assert.ok(Number.isFinite(Date.parse(audit.startedAt))&&Date.parse(audit.completedAt)>=Date.parse(audit.startedAt));
 for(const reel of audit.reels){
  assert.match(reel.code,/^[A-Za-z0-9_-]{5,20}$/);
  assert.equal(reel.artist?.username,username);
  assert.equal(reel.sourceUrl,`https://www.instagram.com/reel/${reel.code}/`);
  assert.ok(reel.likeCount===null||Number.isSafeInteger(reel.likeCount)&&reel.likeCount>=0);
  assert.ok(Number.isFinite(Date.parse(reel.publishedAt)));
 }
 const excluded=audit.sourceExcluded||[];
 assert.deepEqual([...audit.reels.map(r=>r.code),...excluded.map(r=>r.code)].sort(),[...audit.profile.codes].sort());
 assert.equal(new Set(audit.profile.codes).size,audit.profile.codes.length);
 for(const item of excluded){
  assert.ok(['no_audio','private_source'].includes(item.reason));
  assert.match(item.code,item.reason==='private_source'?/^[A-Za-z0-9_-]{5,64}$/:/^[A-Za-z0-9_-]{5,20}$/);
  assert.equal(item.evidenceFile,path.join(evidenceRoot,username,`source-check-${item.code}.json`));
  const bytes=fs.readFileSync(item.evidenceFile),e=JSON.parse(bytes);
  assert.equal(createHash('sha256').update(bytes).digest('hex'),item.sha256);
  assert.equal(e.username,username);assert.equal(e.code,item.code);assert.equal(e.status,200);
  if(item.reason==='no_audio'){
   assert.equal(e.hasAudio,false);
   assert.ok(e.authors.some(a=>a.username===username&&a.isPrivate===false));
  }
  else{
   assert.equal(e.sourceUrl,`https://www.instagram.com/reel/${item.code}/`);
   assert.equal(e.sourceOwner?.isPrivate,true);
   assert.ok(e.authors.some(a=>a.username===e.sourceOwner.username&&a.isPrivate===true));
   assert.ok(e.authors.some(a=>a.username===username));
  }
  assert.ok(Date.parse(e.checkedAt)>=Date.parse(audit.startedAt)&&Date.parse(e.checkedAt)<=Date.parse(audit.completedAt));
 }
 for(const error of audit.errors){
  assert.equal(error.resolution?.reason,'verified_no_audio');
  assert.ok(excluded.some(e=>e.code===error.code&&e.evidenceFile===error.resolution.evidenceFile));
 }
 return {reels:audit.reels.length,totalDiscovered:audit.profile.codes.length,sourceExcluded:excluded.map(e=>({code:e.code,reason:e.reason,sha256:e.sha256}))};
}
