import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import {inspectPrivateConfiguration,findStaleAttachmentPaths,PRIVATE_FILES} from '../../scripts/outreach-doctor.mjs';

test('workstation checks reject missing or unsafe private config without exposing credentials',async()=>{
 const root=await fs.mkdtemp(path.join(tmpdir(),'coverlane-doctor-'));
 try{
  assert.ok(inspectPrivateConfiguration(root).every(c=>c.status==='missing'));
  const dir=path.join(root,'.data/private');await fs.mkdir(dir,{recursive:true});
  for(const name of PRIVATE_FILES){const value=name==='songify-supabase-keys.json'?JSON.stringify([{name:'service_role',api_key:'fixture-only-secret-value-not-a-real-key'}]):name==='coverlane-sync-deployment.json'?JSON.stringify({actorId:'fixture-actor'}):'fixture-only';await fs.writeFile(path.join(dir,name),value,{mode:0o600});}
  const checks=inspectPrivateConfiguration(root);assert.ok(checks.every(c=>c.status==='ok'));assert.ok(!JSON.stringify(checks).includes('fixture-only'));
  await fs.chmod(path.join(dir,'coverlane-apify-token'),0o644);assert.equal(inspectPrivateConfiguration(root).find(c=>c.check==='coverlane-apify-token').status,'permissions');
  await fs.writeFile(path.join(dir,'songify-supabase-keys.json'),'invalid');assert.equal(inspectPrivateConfiguration(root)[0].status,'invalid');
 }finally{await fs.rm(root,{recursive:true,force:true});}
});
test('relocated attachment warning identifies creators without altering their draft history',async()=>{
 const root=await fs.mkdtemp(path.join(tmpdir(),'coverlane-doctor-state-'));
 try{
  const dir=path.join(root,'.data/outreach/artist');await fs.mkdir(dir,{recursive:true});const file=path.join(dir,'state.json');
  const bytes=JSON.stringify({draft:{id:'saved-draft'},attachments:[{path:path.join(root,'old-location/preview.png')}]});await fs.writeFile(file,bytes);
  assert.deepEqual(findStaleAttachmentPaths(root),['artist']);assert.equal(await fs.readFile(file,'utf8'),bytes);
 }finally{await fs.rm(root,{recursive:true,force:true});}
});
