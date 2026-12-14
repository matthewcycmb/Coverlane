import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { profileLink, publicContacts, verifyProfileShape, selectCover, composeOutreach, saveState, readState, withOutreachLock, assertDraftReady, gmailPayload, OUTREACH_SENDER, digest } from '../creator-outreach.mjs';
import { verifyHostedMedia, ensureHostedCreator } from '../outreach-hosted.mjs';
const track={id:'Cover_123',title:'Guitar cover',likeCount:1000,duration:30,publication:{status:'published'},audio:'artist-Cover_123.m4a',video:'artist-Cover_123.mp4',artwork:'artist-Cover_123.jpg',sourceUrl:'https://www.instagram.com/reel/Cover_123/'};
const profile={username:'artist',source:'instagram',name:'Artist',avatar:'artist-avatar.jpg',tracks:[track]};
const ready=()=>({stage:'ready_to_draft',verification:{checkedAt:new Date().toISOString()},contact:{email:'artist@example.com',source:'https://www.instagram.com/artist/',evidence:'Bookings: artist@example.com'},attachments:[{path:'/tmp/preview.png'}],message:composeOutreach({name:'Artist',attachmentCount:1})});

test('profile query strings do not change identity; non-Instagram links are rejected',()=>{
  assert.equal(profileLink('https://www.instagram.com/Artist/reels/?a=abc'),'https://coverlane.app/artist/artist/');
  for(const input of ['https://evil.test/artist','https://instagram.com.evil.test/artist','https://www.instagram.com/reel/123456','../../private'])assert.throws(()=>profileLink(input));
});
test('contacts use explicit public evidence, deduplicate, and retain ambiguity',()=>{
  assert.deepEqual(publicContacts({...profile,biography:'No email; DM me'}),[]);
  const found=publicContacts({...profile,biography:'Collabs: artist@example.com\nManagement: agent@example.com',businessEmail:'ARTIST@example.com'});
  assert.equal(found.length,2);assert.equal(found[0].email,'artist@example.com');assert.match(found[0].evidence,/Collabs:/);
});
test('social profile URLs are not email contacts, while real addresses stay intact',()=>{
  const biography='Email: guitar.les@example.com\nwww.tiktok.com/@guitar.les?_r=1\nhttps://example.com/profile/name@example.org';
  const found=publicContacts({...profile,biography});
  assert.deepEqual(found.map(contact=>contact.email),['guitar.les@example.com']);
  assert.equal(found[0].evidence,'Email: guitar.les@example.com');
  assert.deepEqual(publicContacts({...profile,biography:'🎵 www.tiktok.com/@guitar.les'}),[]);
  assert.deepEqual(publicContacts({...profile,biography:'Support: team/support@example.com\nBookings: www.artist@example.com'}).map(contact=>contact.email),['team/support@example.com','www.artist@example.com']);
});
test('verification rejects hidden, wrong-owner, broken, unknown-like and duplicate tracks',()=>{
  assert.equal(verifyProfileShape(profile,'artist').length,1);
  for(const p of [{...profile,reviewOnly:true},{...profile,username:'different'},{...profile,tracks:[]},...[
    {...track,likeCount:999},{...track,likeCount:null},{...track,audio:null},{...track,publication:{status:'deleted'}},{...track,sourceUrl:'https://evil.test/reel/Cover_123/'},
  ].map(t=>({...profile,tracks:[t]})),{...profile,tracks:[track,track]}])assert.throws(()=>verifyProfileShape(p,'artist'));
});
test('random cover remains stable after retry; removed covers are replaced',()=>{
  const rows=[track,{...track,id:'Second_12'}];let calls=0;
  assert.equal(selectCover(rows,null,()=>{calls++;return 1}).id,'Second_12');
  assert.equal(selectCover(rows,'Second_12',()=>{throw Error('Must not reshuffle')}).id,'Second_12');
  assert.equal(selectCover([track],'Second_12',()=>0).id,'Cover_123');assert.equal(calls,1);
});
test('email preserves supplied pitch, escapes creator names, and requires an actual preview',()=>{
  const message=composeOutreach({name:'Artist <script>',artistType:'cellists',attachmentCount:1});
  assert.equal(message.subject,'Artist <script>, I made a playlist for you');
  assert.match(message.text,/I'm Matthew\. I'm 16/);assert.match(message.text,/30K\+ downloads/);assert.match(message.text,/13.1K followers/);
  assert.match(message.text,/currently in beta.*few cellists/);assert.match(message.text,/replying to this email!/);assert.match(message.text,/P\.S I reply in under 5 minutes/);
  assert.ok(message.text.endsWith('Best,\nMatthew'));assert.doesNotMatch(message.text,/15-minute|instagram\.com\/reel|coverlane\.app\/artist/);
  assert.match(message.html,/Artist &lt;script&gt;/);assert.ok(!message.html.includes('<script>'));
  assert.match(message.html,/font-family:Arial,Helvetica,sans-serif;font-size:16px;font-weight:400/);
  assert.match(message.html,/href="https:\/\/konvoinstall\.com"/);
  assert.match(composeOutreach({name:'Artist',attachmentCount:1}).text,/few cover artists/);
  assert.throws(()=>composeOutreach({name:'Artist',attachmentCount:0}));
  assert.throws(()=>composeOutreach({name:'\n ',attachmentCount:1}));
});
test('draft gates reject stale verification, incomplete work, missing contact and duplicate attempts',()=>{
  assert.doesNotThrow(()=>assertDraftReady(ready()));
  for(const override of [{stage:'verifying'},{error:'Media failed'},{contact:null},{attachments:[]},{verification:{checkedAt:'invalid'}},{verification:{checkedAt:'2000-01-01'}},{draft:{id:'saved'}},{draftIntent:{startedAt:'now'}}])assert.throws(()=>assertDraftReady({...ready(),...override}));
});
test('Gmail payload is draft data with proper sender, recipient, alternatives and attachment paths',()=>{
  const payload=gmailPayload(ready());assert.equal(payload.from_address,OUTREACH_SENDER);assert.equal(payload.to,'artist@example.com');
  assert.equal(payload.payload.mime_type,'multipart/alternative');assert.equal(payload.payload.parts.length,2);assert.deepEqual(payload.attachment_files,['/tmp/preview.png']);assert.equal(payload.send,undefined);
});
test('manual attachments are an explicit per-draft choice with a verified personal greeting',()=>{
  const message=composeOutreach({name:'Kya Smith',greetingName:'Kya',attachmentCount:0,manualAttachments:true});
  assert.ok(message.text.startsWith('Hey, Kya\n\n'));
  assert.equal(message.subject,'Kya Smith, I made a playlist for you');
  assert.match(message.text,/please see the attachments below/); // Matthew adds these before sending.
  const state={...ready(),attachments:[],message,draftPreferences:{manualAttachments:true}};
  assert.doesNotThrow(()=>assertDraftReady(state));
  assert.equal(gmailPayload(state).attachment_files,undefined);
  assert.throws(()=>assertDraftReady({...state,draftPreferences:{manualAttachments:false}}));
  assert.throws(()=>assertDraftReady({...state,draftIntent:{startedAt:'now'}}));
  assert.throws(()=>composeOutreach({name:'Kya Smith',greetingName:' ',attachmentCount:0,manualAttachments:true}));
});
test('CLI records a verified draft with zero attachments only after explicit manual composition',async()=>{
  const root=await mkdtemp(path.join(tmpdir(),'outreach-manual-')),dir=path.join(root,'artist');
  const run=(...args)=>spawnSync(process.execPath,['scripts/creator-outreach.mjs',...args],{encoding:'utf8',env:{...process.env,COVERLANE_OUTREACH_DIR:root}});
  try {
    await saveState(dir,{...ready(),name:'Kya Smith',stage:'awaiting_previews'});
    let result=run('compose-manual','artist','Kya');assert.equal(result.status,0,result.stderr);
    let state=await readState(dir);assert.deepEqual(state.attachments,[]);assert.ok(state.message.text.startsWith('Hey, Kya\n'));
    const check=path.join(root,'check.json');
    await writeFile(check,JSON.stringify({account:OUTREACH_SENDER,username:'artist',recipient:state.contact.email,checkedAt:new Date().toISOString(),matches:[]}));
    result=run('begin-draft','artist',check);assert.equal(result.status,0,result.stderr);assert.equal(JSON.parse(result.stdout).attachment_files,undefined);
    const receipt=path.join(root,'receipt.json');
    await writeFile(receipt,JSON.stringify({account:OUTREACH_SENDER,to:state.contact.email,subject:state.message.subject,id:'mock-draft',messageId:'mock-message',bodyHash:digest(state.message.text),isDraft:true,isSent:false,attachments:[]}));
    result=run('record-draft','artist',receipt);assert.equal(result.status,0,result.stderr);
    state=await readState(dir);assert.equal(state.stage,'drafted');assert.equal(state.draftIntent,undefined);
    assert.notEqual(run('compose-manual','artist','Kya').status,0,'Existing drafts must not be recreated');
  } finally {await rm(root,{recursive:true,force:true});}
});
test('state survives restart and a concurrent process cannot double-run the creator',async()=>{
  const dir=await mkdtemp(path.join(tmpdir(),'outreach-test-'));
  try {
    await withOutreachLock(dir,async()=>{await saveState(dir,{stage:'verified',runId:'same-run'});await assert.rejects(()=>withOutreachLock(dir,async()=>{}),/already running/);});
    assert.equal((await readState(dir)).runId,'same-run');await assert.rejects(()=>readFile(path.join(dir,'lock')),/ENOENT/);
    await assert.rejects(()=>withOutreachLock(dir,async()=>{throw Error('interrupted')}),/interrupted/);
    await withOutreachLock(dir,async()=>{await saveState(dir,{stage:'resumed'});});assert.equal((await readState(dir)).stage,'resumed');
  } finally {await rm(dir,{recursive:true,force:true});}
});
test('media verification checks range semantics and file signatures, never plays audio',async()=>{
  const client={storage:{from:()=>({createSignedUrls:async files=>({data:files.map(file=>({path:file,signedUrl:'https://media.test/'+file}))})})}};
  const fetcher=async(url)=>{const image=url.endsWith('.jpg');const b=Buffer.alloc(128);if(image){b[0]=255;b[1]=216;}else b.write('ftyp',4);return new Response(b,{status:206,headers:{'Content-Type':image?'image/jpeg':url.endsWith('.m4a')?'audio/mp4':'video/mp4'}});};
  assert.equal(await verifyHostedMedia(client,profile,{fetcher}),4);
  await assert.rejects(()=>verifyHostedMedia(client,profile,{fetcher:async()=>new Response('not media',{status:200})}),/range check failed/);
  await assert.rejects(()=>verifyHostedMedia(client,profile,{fetcher:async()=>new Response(Buffer.alloc(128),{status:206,headers:{'Content-Type':'image/jpeg'}})}),/Invalid media/);
});

function importFixture({privateProfile=false,partial=false,mediaFails=false,lostStart=false,workerFails=false,providerAuditPartial=false,providerUsage=0,providerLimit=5,sharedAllowance=0,pendingReservations=0}={}) {
  const db={sf_creators:[],sf_deleted_creators:[],cl_sync_sources:[],cl_sync_candidates:[],cl_sync_spend:[]};
  let starts=0,verified=false,publishedBeforeVerification=false;
  const client={from(table){
    let filters=[],operation='read',value,single=false;
    const q={select(){return q},eq(k,v){filters.push(x=>x[k]===v);return q},is(k,v){filters.push(x=>(x[k]??null)===v);return q},single(){single=true;return q},maybeSingle(){single=true;return q},update(v){operation='update';value=v;return q},upsert(v){operation='upsert';value=v;return q},then(resolve,reject){return Promise.resolve().then(()=>{
      let rows=db[table].filter(x=>filters.every(f=>f(x)));
      if(operation==='update')rows.forEach(x=>Object.assign(x,value));
      if(operation==='upsert'){if(!db[table].some(x=>x.username===value.username))db[table].push({...value});rows=db[table];}
      return {data:single?rows[0]??null:rows,error:null};
    }).then(resolve,reject)}};return q;
  },async rpc(name,args){
    if(name==='cl_sync_api'&&args.action==='health')return {data:{enabled:true,maxRunCharge:.35,accountCreditCeiling:4.5+sharedAllowance,monthlyProviderLimit:4+sharedAllowance,reservedOrSpent:0,pendingProviderReservations:pendingReservations}};
    if(name==='cl_outreach_reserve'){const id='reservation-'+db.cl_sync_spend.length;db.cl_sync_spend.push({id,provider_run:args.request_key});return {data:id};}
    if(name==='sf_api'){if(!args.payload.reviewOnly&&!verified)publishedBeforeVerification=true;const row=db.sf_creators[0];if(row)row.data=args.payload;else db.sf_creators.push({username:'artist',data:args.payload});return {data:true};}
    throw Error('Unexpected RPC');
  }};
  const provider={async scrape(options){
    assert.equal(options.runId,'discovery-run','verification must reuse the paid discovery run');
    return {complete:!providerAuditPartial,reels:[{code:track.id}],cost:.01};
  },async api(route){
    if(route==='users/me/limits')return {data:{current:{monthlyUsageUsd:providerUsage},limits:{maxMonthlyUsageUsd:providerLimit}}};
    if(route.startsWith('acts/apify~instagram-profile-scraper/'))return {data:{id:'profile-run'}};
    if(route==='actor-runs/profile-run')return {data:{id:'profile-run',status:'SUCCEEDED',usageTotalUsd:.002,defaultDatasetId:'profile-dataset'}};
    if(route.startsWith('datasets/profile-dataset'))return [{id:'123456',username:'artist',fullName:'Artist',biography:'Collabs: artist@example.com',followersCount:100,isPrivate:privateProfile}];
    if(route.startsWith('acts/worker/runs')) {
      starts++;
      if(lostStart)throw Error('Connection lost after start');
      const source=db.cl_sync_sources[0];
      db.cl_sync_spend.find(s=>s.id===source.job.reservation).provider_run='discovery-run';
      source.job=null;source.last_success_at=partial?null:new Date().toISOString();source.last_error=partial?'Discovery incomplete':null;
      db.sf_creators[0].data.tracks=workerFails?[]:[track];db.cl_sync_candidates.push({username:'artist',code:track.id,status:workerFails?'eligible':'published',last_error:workerFails?'fetch failed':null});
      return {data:{id:'worker-run'}};
    }
    if(route==='actor-runs/worker-run')return {data:{id:'worker-run',status:workerFails?'FAILED':'SUCCEEDED'}};
    throw Error('Unexpected provider request: '+route);
  }};
  return {db,client,provider,workerActorId:'worker',sleep:async()=>{},log:()=>{},storeAvatar:async()=>profile.avatar,verifyMedia:async()=>{if(mediaFails)throw Error('Media unavailable');verified=true},stats:()=>({starts,verified,publishedBeforeVerification})};
}
test('a new artist stages privately, imports media, verifies, then publishes exactly once',async()=>{
  const dir=await mkdtemp(path.join(tmpdir(),'outreach-import-')),fixture=importFixture(),state={};
  try {
    const result=await ensureHostedCreator('artist',dir,state,fixture);
    assert.equal(result.reviewOnly,false);assert.equal(result.tracks.length,1);assert.equal(state.import.complete,true);
    assert.deepEqual(fixture.stats(),{starts:1,verified:true,publishedBeforeVerification:false});
    await ensureHostedCreator('artist',dir,state,fixture);assert.equal(fixture.stats().starts,1);
  }finally{await rm(dir,{recursive:true,force:true});}
});
test('private accounts, partial scans and failed media checks never publish outreach profiles',async()=>{
  for(const scenario of [{privateProfile:true},{partial:true},{mediaFails:true}]) {
    const dir=await mkdtemp(path.join(tmpdir(),'outreach-import-')),fixture=importFixture(scenario);
    try {await assert.rejects(()=>ensureHostedCreator('artist',dir,{},fixture),scenario.privateProfile?/unavailable or private/:scenario.partial?/discovery is incomplete/:/Media unavailable/);assert.ok(!fixture.db.sf_creators[0]||fixture.db.sf_creators[0].data.reviewOnly);assert.equal(fixture.stats().publishedBeforeVerification,false);}
    finally{await rm(dir,{recursive:true,force:true});}
  }
});
test('ambiguous cloud start persists intent and cannot spawn a second paid run on resume',async()=>{
  const dir=await mkdtemp(path.join(tmpdir(),'outreach-import-')),fixture=importFixture({lostStart:true}),state={};
  try {
    await assert.rejects(()=>ensureHostedCreator('artist',dir,state,fixture),/Connection lost/);
    assert.equal((await readState(dir)).import.workerStarting,true);
    await assert.rejects(()=>ensureHostedCreator('artist',dir,state,fixture),/reconciliation/);
    assert.equal(fixture.stats().starts,1);
  } finally{await rm(dir,{recursive:true,force:true});}
});
test('independent provider audit rejects a capped scan even when the worker reports success',async()=>{
  const dir=await mkdtemp(path.join(tmpdir(),'outreach-import-')),fixture=importFixture({providerAuditPartial:true}),state={};
  try {
    await assert.rejects(()=>ensureHostedCreator('artist',dir,state,fixture),/independent provider verification/);
    assert.equal(fixture.db.sf_creators[0].data.reviewOnly,true);
    assert.equal(state.import.discoveryAudit.complete,false);
    assert.equal(fixture.stats().starts,1);
    assert.equal(fixture.stats().verified,false);
  } finally {await rm(dir,{recursive:true,force:true});}
});
test('manual imports honor shared credit, expiry, provider headroom and pending reservations',async()=>{
  for(const scenario of [
    {providerUsage:5.4,providerLimit:10,sharedAllowance:5,allowed:true},
    {providerUsage:5.4,providerLimit:10,sharedAllowance:0},
    {providerUsage:4.6,providerLimit:5,sharedAllowance:5},
    {providerUsage:8.8,providerLimit:10,sharedAllowance:5,pendingReservations:1},
    {providerUsage:4.6,ceiling:4.9},
    {providerUsage:0,ceiling:5},
  ]) {
    const {ceiling}=scenario;
    const dir=await mkdtemp(path.join(tmpdir(),'outreach-credit-')),fixture=importFixture(scenario);
    fixture.db.sf_creators.push({username:'artist',data:{...profile,reviewOnly:true}});
    fixture.db.cl_sync_spend.push({id:'saved-reservation',provider_run:'outreach:artist:history'});
    const state={import:{createdProfile:true,discovery:{kind:'discover',reservation:'saved-reservation',limit:500,maxCharge:.05},
      ...(ceiling===undefined?{}:{creditApproval:{maxMonthlyUsageUsd:ceiling}})}};
    try {
      if(scenario.allowed)assert.equal((await ensureHostedCreator('artist',dir,state,fixture)).reviewOnly,false);
      else {await assert.rejects(()=>ensureHostedCreator('artist',dir,state,fixture),ceiling===5?/Invalid approved/:/credit budget/);assert.equal(fixture.stats().starts,0);}
    } finally {await rm(dir,{recursive:true,force:true});}
  }
});
test('failed media preserves completed discovery and repairs older checkpoints without another scrape',async()=>{
  const dir=await mkdtemp(path.join(tmpdir(),'outreach-import-')),fixture=importFixture({workerFails:true}),state={};
  try {
    await assert.rejects(()=>ensureHostedCreator('artist',dir,state,fixture),/Media import FAILED/);
    assert.equal((await readState(dir)).import.discovery.runId,'discovery-run');
    delete state.import.discovery.runId;
    await assert.rejects(()=>ensureHostedCreator('artist',dir,state,fixture),/media files need retrying/);
    assert.equal(state.import.discovery.runId,'discovery-run');
    assert.equal(fixture.stats().starts,1);
    assert.equal(fixture.db.sf_creators[0].data.reviewOnly,true);
  } finally {await rm(dir,{recursive:true,force:true});}
});

test('profile-only preparation stages identity without purchasing discovery or running media',async()=>{
  const dir=await mkdtemp(path.join(tmpdir(),'outreach-profile-only-')),fixture=importFixture(),state={};
  try{
    const result=await ensureHostedCreator('artist',dir,state,{...fixture,stageOnly:true});
    assert.equal(result.reviewOnly,true);assert.equal(state.import.createdProfile,true);
    assert.equal(state.import.profileUserId,'123456');
    assert.equal(state.import.discovery,undefined);assert.equal(state.import.workerRun,undefined);
    assert.equal(fixture.db.cl_sync_spend.length,1); // Profile lookup only.
    assert.deepEqual(fixture.stats(),{starts:0,verified:false,publishedBeforeVerification:false});
    await ensureHostedCreator('artist',dir,state,{...fixture,stageOnly:true});
    assert.equal(fixture.db.cl_sync_spend.length,1);
    await assert.rejects(()=>ensureHostedCreator('artist',dir,{}, {...fixture,stageOnly:true}),/withheld/);
  }finally{await rm(dir,{recursive:true,force:true});}
});
