import test from 'node:test';import assert from 'node:assert/strict';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';import {createHash} from 'node:crypto';
import {validateBrowserAudit} from '../outreach-browser-audit.mjs';
const username='artist';
const fresh=()=>({username,kind:'public-browser-reels',complete:true,startedAt:'2026-12-03T10:00:00Z',completedAt:'2026-12-03T10:10:00Z',profile:{complete:true,codes:['Reel_123']},reels:[{code:'Reel_123',artist:{username},sourceUrl:'https://www.instagram.com/reel/Reel_123/',likeCount:1000,publishedAt:'2026-12-01T00:00:00Z'}],errors:[]});
test('complete browser audit accounts for every discovered Reel and retains unknown likes',()=>{
 const audit=fresh();assert.equal(validateBrowserAudit(audit,username).reels,1);audit.reels[0].likeCount=null;assert.equal(validateBrowserAudit(audit,username).reels,1);
});
test('partial discovery, changed ownership, duplicate codes and unresolved errors fail closed',()=>{
 for(const mutate of [a=>a.complete=false,a=>a.profile.complete=false,a=>a.profile.codes.push('Missing_1'),a=>a.profile.codes.push('Reel_123'),a=>a.reels[0].artist.username='someone_else',a=>a.reels[0].likeCount=-1,a=>a.completedAt='invalid',a=>a.errors.push({message:'fetch failed'})]){const a=fresh();mutate(a);assert.throws(()=>validateBrowserAudit(a,username));}
});
test('silent Reel exclusion requires matching public owner evidence and unchanged file hash',()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'coverlane-browser-audit-'));
 try{
  fs.mkdirSync(path.join(root,username));const file=path.join(root,username,'source-check-Reel_123.json');
  const evidence={username,code:'Reel_123',status:200,hasAudio:false,authors:[{username,isPrivate:false}],checkedAt:'2026-12-03T10:05:00Z'};
  fs.writeFileSync(file,JSON.stringify(evidence));const sha256=createHash('sha256').update(fs.readFileSync(file)).digest('hex');
  const a=fresh();a.reels=[];a.sourceExcluded=[{code:'Reel_123',reason:'no_audio',evidenceFile:file,sha256}];a.errors=[{code:'Reel_123',resolution:{reason:'verified_no_audio',evidenceFile:file}}];
  assert.equal(validateBrowserAudit(a,username,{evidenceRoot:root}).totalDiscovered,1);
  fs.writeFileSync(file,JSON.stringify({...evidence,hasAudio:true}));assert.throws(()=>validateBrowserAudit(a,username,{evidenceRoot:root}));
 }finally{fs.rmSync(root,{recursive:true,force:true});}
});
test('private-source collaboration exclusions require exact owner evidence and preserve every discovered code',()=>{
 const root=fs.mkdtempSync(path.join(os.tmpdir(),'coverlane-browser-private-source-'));
 const code='ExtendedCode_12345678901234567890';
 try{
  fs.mkdirSync(path.join(root,username));
  const file=path.join(root,username,`source-check-${code}.json`);
  const evidence={username,code,status:200,sourceUrl:`https://www.instagram.com/reel/${code}/`,sourceOwner:{username:'private_poster',isPrivate:true},authors:[{username:'private_poster',isPrivate:true},{username}],checkedAt:'2026-12-03T10:05:00Z'};
  const a=fresh();a.reels=[];a.profile.codes=[code];
  const save=e=>{fs.writeFileSync(file,JSON.stringify(e));a.sourceExcluded=[{code,reason:'private_source',evidenceFile:file,sha256:createHash('sha256').update(fs.readFileSync(file)).digest('hex')}];};
  save(evidence);assert.equal(validateBrowserAudit(a,username,{evidenceRoot:root}).totalDiscovered,1);
  for(const change of [{sourceOwner:{username:'private_poster',isPrivate:false}},{sourceOwner:{username:'other',isPrivate:true}},{authors:[{username:'private_poster',isPrivate:true}]},{authors:[{username}]},{sourceUrl:'https://example.com/'},{status:403}]){
   save({...evidence,...change});assert.throws(()=>validateBrowserAudit(a,username,{evidenceRoot:root}));
  }
  save(evidence);a.profile.codes=[];assert.throws(()=>validateBrowserAudit(a,username,{evidenceRoot:root}));
 }finally{fs.rmSync(root,{recursive:true,force:true});}
});
