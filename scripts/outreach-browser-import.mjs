// Operator import from a complete, timestamped public-browser scan. No provider
// jobs are invented; observation, eligibility and publication use the sync API.
import fs from 'node:fs';
import { mkdtemp, rm, statfs, stat, rename } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import {validateBrowserAudit} from '../server/outreach-browser-audit.mjs';
import {DiskBudget,planMedia} from '../server/outreach-media-budget.mjs';
import { hostedClient, BACKEND, getHostedProfile, verifyHostedMedia } from '../server/outreach-hosted.mjs';
import { withOutreachLock, readState, saveState, verifyProfileShape } from '../server/creator-outreach.mjs';
import { createSyncClient, uploadProcessed, safeSyncError } from '../server/cloud-sync-worker.mjs';
import { extractTrack, download, run } from '../server/media.mjs';
import { meetsDurationMinimum, meetsEngagementMinimum, withCreatorPolicy } from '../supabase/functions/_shared/catalog.mjs';

import { parseProfile } from '../server/domain.mjs';
if (!process.argv[2] || process.argv.includes('--help')) {
  console.log('Usage: npm run outreach:browser-import -- <Instagram URL or username>\nRequires a complete browser audit and a staged profile created by outreach prepare-profile.');
  process.exit(process.argv.includes('--help') ? 0 : 1);
}
const username = parseProfile(process.argv[2]);

const concurrency=Number(process.env.COVERLANE_OUTREACH_CONCURRENCY || 1);
const adaptiveDisk=true;
assert.ok([1,2,3].includes(concurrency));
assert.ok(concurrency<3||adaptiveDisk,'Three transfers require bounded disk reservations');
if(concurrency===2&&!adaptiveDisk){const disk=await statfs(tmpdir());assert.ok(disk.bavail*disk.bsize>=1024*1024*1024,'Two transfers require at least 1 GiB free at start');}
const dir = `.data/outreach/${username}`, client = hostedClient();
const ok = r => { if (r.error) throw r.error; return r.data; };
async function candidateRows(columns, status) {
  const rows=[];
  for(let from=0;from<10000;from+=500){
    let query=client.from('cl_sync_candidates').select(columns).eq('username',username).order('code',{ascending:true}).range(from,from+499);
    if(status)query=query.eq('status',status);
    const page=ok(await query);rows.push(...page);
    if(page.length<500)return rows;
  }
  throw new Error('Candidate pagination exceeded the verified scan bound');
}
const rpc = createSyncClient({url: BACKEND + '/functions/v1/creator-sync', token: fs.readFileSync('.data/private/coverlane-sync-worker-token', 'utf8').trim()});
const bytes = fs.readFileSync(`${dir}/browser-discovery.json`), audit = JSON.parse(bytes);
const hash = createHash('sha256').update(bytes).digest('hex');
assert.equal(audit.username, username);
assert.equal(audit.kind, 'public-browser-reels');
assert.equal(audit.complete, true); assert.equal(audit.profile.complete, true);
const browserCounts=validateBrowserAudit(audit,username);
assert.ok(Date.parse(audit.completedAt) >= Date.parse(audit.startedAt));
for (const reel of audit.reels) {
  assert.equal(reel.artist?.username, username);
  assert.match(reel.code, /^[A-Za-z0-9_-]{5,20}$/);
  assert.equal(reel.sourceUrl, `https://www.instagram.com/reel/${reel.code}/`);
  assert.ok(Number.isFinite(Date.parse(reel.publishedAt)));
  assert.ok(reel.likeCount === null || Number.isInteger(reel.likeCount) && reel.likeCount >= 0);
}

await withOutreachLock('.data/outreach/.browser-media', () => withOutreachLock(dir, async () => {
  const state = await readState(dir);
  assert.ok(state.stage!=='cancelled'&&!state.import?.cancelled, 'This creator was cancelled; explicit operator review is required');
  let stateChain = Promise.resolve();
  const persist = () => {stateChain=stateChain.then(()=>saveState(dir,state));return stateChain;};
  assert.equal(state.username, username);
  assert.equal(state.import?.createdProfile, true);
  assert.ok(!state.import.workerStarting && !state.import.workerRun && !state.import.discovery);
  let profile = await getHostedProfile(client, username);
  if (state.import.complete && profile && !profile.reviewOnly) { console.log('Already published; verify without another import'); return; }
  assert.equal(profile.reviewOnly, true);
  const maximumTracks=state.import.selection?.maximumTracks ?? Infinity;
  assert.ok(maximumTracks===Infinity || Number.isSafeInteger(maximumTracks)&&maximumTracks>0,'Invalid requested import limit');
  const previouslyPublished=profile.tracks.length;
  assert.ok(previouslyPublished<=maximumTracks,'The requested cap is below already imported songs; review before deleting anything');
  const source = ok(await client.from('cl_sync_sources').select('*').eq('username', username).single());
  assert.equal(source.enabled,true,'This creator has automatic importing disabled');
  assert.ok(!source.lease && !source.job, 'An active sync owns this source');
  let budgetRecovery;
  if(source.last_error || source.failures){
    const expected='Provider credit budget reached; automatic sync will resume when allowance is available.';
    assert.equal(source.last_error,expected,'Inspect an unrelated source failure before importing');
    assert.equal(source.failures,1,'Inspect repeated source failures before importing');
    assert.equal(source.last_success_at,null);
    assert.ok(Date.parse(audit.completedAt)>Date.parse(source.last_attempt_at),'Recovery needs a subsequent completed discovery');
    const failedEvents=ok(await client.from('cl_sync_events').select('*').eq('username',username).eq('kind','failed').order('id',{ascending:false}).limit(10));
    assert.equal(failedEvents.length,1);
    assert.equal(failedEvents[0].detail?.message,expected);
    const receiptPath=`${dir}/budget-browser-recovery.json`;
    assert.ok(!fs.existsSync(receiptPath),'Review the existing recovery before resuming');
    budgetRecovery={username,reason:'Completed independent public-browser discovery after a scheduled provider-budget refusal; no provider job started or allowance changed',sourceBefore:source,failedEvents,browserSha256:hash,browserCompletedAt:audit.completedAt,preparedAt:new Date().toISOString()};
    fs.writeFileSync(receiptPath,JSON.stringify(budgetRecovery,null,2),{mode:0o600,flag:'wx'});
    const now=new Date().toISOString();
    const rescheduled=ok(await client.from('cl_sync_sources').update({retry_after:now,next_scan_at:now})
      .eq('username',username).is('lease',null).is('job',null).eq('last_error',expected).eq('failures',1)
      .eq('last_attempt_at',source.last_attempt_at).eq('retry_after',source.retry_after).select('username'));
    assert.equal(rescheduled.length,1,'Source changed before recovery; no overwrite');
    ok(await client.from('cl_sync_events').insert({username,kind:'browser-recovery-scheduled',detail:{sha256:hash,previousFailureEvent:failedEvents[0].id,previousRetryAfter:source.retry_after,providerJobStarted:false,budgetChanged:false}}));
  }
  const observed = await candidateRows('code,status,last_error');
  assert.ok(observed.every(row => audit.reels.some(r => r.code === row.code)));
  // Do not re-observe failed candidates: that would erase their failure history.
  assert.ok(observed.every(row => !row.last_error), 'Inspect existing media errors before resuming');
  if (state.import.discoveryAudit) assert.equal(state.import.discoveryAudit.sha256, hash);
  state.import.discoveryAudit = {kind:audit.kind,complete:true,...browserCounts,sha256:hash,
    startedAt:audit.startedAt,completedAt:audit.completedAt,checkedAt:new Date().toISOString(),
    receipt:path.resolve(`${dir}/browser-discovery.json`),providerScanStarted:false};
  if (state.error && !state.import.providerBudgetNote) state.import.providerBudgetNote = {message:state.error,at:new Date().toISOString()};
  const record = {startedAt:new Date().toISOString(),concurrency,adaptiveDisk,requested:[],published:[],excluded:[],errors:[],prepared:{},videoCompression:{}};
  const diskBudget=new DiskBudget({keepFree:512*1024*1024});
  state.import.localConcurrentRuns ||= []; state.import.localConcurrentRuns.push(record);
  await persist();
  const claimed = await rpc('claim', {username});
  assert.ok(claimed?.lease, 'Source could not be claimed');
  const identity = {username,lease:claimed.lease};
  let leaseError;
  const heartbeat = setInterval(() => void rpc('heartbeat', identity).catch(error => {leaseError=error;}), 60000); heartbeat.unref();
  try {
    const missing = audit.reels.filter(r => !observed.some(row => row.code === r.code));
    for (let i=0; i<missing.length; i+=50) {
      if (leaseError) throw leaseError;
      await rpc('observe', {...identity,reels:missing.slice(i,i+50)});
    }
    const all = await candidateRows('code,status,last_error');
    assert.equal(all.length,audit.reels.length);
    assert.deepEqual(all.map(x=>x.code).sort(),audit.reels.map(x=>x.code).sort());
    if (!state.import.browserRecorded) {
      const existing = ok(await client.from('cl_sync_events').select('detail').eq('username',username).eq('kind','browser-discovery'));
      if (!existing.some(row=>row.detail?.sha256===hash)) ok(await client.from('cl_sync_events').insert({username,kind:'browser-discovery',detail:{complete:true,...browserCounts,sha256:hash,startedAt:audit.startedAt,completedAt:audit.completedAt}}));
      const health = await rpc('health');
      const interval = Number(health.discoveryMinutes);
      assert.ok(Number.isFinite(interval) && interval>=1);
      let sourceUpdate=client.from('cl_sync_sources').update({
        last_success_at:audit.completedAt,
        scan_since:new Date(Math.max(Date.parse(source.scan_since),Date.parse(audit.startedAt)-2*3600000)).toISOString(),
        scan_limit:100,next_scan_at:new Date(Date.parse(audit.completedAt)+interval*60000).toISOString(),
        ...(budgetRecovery?{last_error:null,failures:0}:{})
      }).eq('username',username).eq('lease',claimed.lease).is('job',null);
      sourceUpdate=budgetRecovery?sourceUpdate.eq('last_error',budgetRecovery.sourceBefore.last_error).eq('failures',1):sourceUpdate.is('last_error',null);
      const updated=ok(await sourceUpdate.select('username'));
      assert.equal(updated.length,1);
      if(budgetRecovery){
        const original=ok(await client.from('cl_sync_events').select('*').eq('id',budgetRecovery.failedEvents[0].id).single());
        assert.deepEqual(original,budgetRecovery.failedEvents[0]);
        budgetRecovery.completedAt=new Date().toISOString();budgetRecovery.originalFailureEventPreserved=true;
        budgetRecovery.observedCandidates=all.length;
        ok(await client.from('cl_sync_events').insert({username,kind:'browser-recovery-complete',detail:{sha256:hash,previousFailureEvent:original.id,candidates:all.length,providerJobStarted:false,budgetChanged:false}}));
        fs.writeFileSync(`${dir}/budget-browser-recovery.json`,JSON.stringify(budgetRecovery,null,2),{mode:0o600});
        state.import.sourceBudgetRecovery={receipt:path.resolve(`${dir}/budget-browser-recovery.json`),completedAt:budgetRecovery.completedAt,originalFailureEvent:original.id};
      }
      state.import.browserRecorded = true; await persist();
    }
    const candidates=await candidateRows('code,metadata,likes,last_error','eligible');
    for (const row of candidates) assert.ok(row.metadata.artist?.username===username && meetsEngagementMinimum(withCreatorPolicy(row.metadata,username)) && !row.last_error);
    candidates.sort((a,b)=>b.likes-a.likes);
    record.requested=candidates.map(row=>row.code);await persist();
    console.log(JSON.stringify({username,scanned:audit.reels.length,eligible:candidates.length}));
    let cursor=0,stopping=false,inFlight=0;
    const worker=async()=>{while(!stopping&&cursor<candidates.length){
      // Reserve a remaining song slot before starting each transfer. Short
      // clips release their slot so the next most-liked candidate can fill it.
      if(previouslyPublished+record.published.length+inFlight>=maximumTracks)break;
      const row=candidates[cursor++];
      inFlight++;
      try {
      if (leaseError) throw leaseError;
      let resourcePlan,releaseDisk=()=>{};
      if(adaptiveDisk){
        resourcePlan=await planMedia(row.metadata);
        releaseDisk=await diskBudget.acquire(resourcePlan.workingBytes,()=>{
          if(leaseError)throw leaseError;
          if(stopping)throw new Error('Another transfer stopped; retaining the remaining candidates');
        });
      }else{
        const disk=await statfs(tmpdir()),reserveMiB=record.concurrency===1?512:768;
        if(disk.bavail*disk.bsize<reserveMiB*1024*1024)throw new Error('Disk safeguard: transfers paused');
      }
      let folder;
      try{folder=await mkdtemp(path.join(tmpdir(),`coverlane-browser-${username}-`));}
      catch(error){releaseDisk();throw error;}
      try {
        const signal=AbortSignal.timeout(600000), uploads=await rpc('upload',{...identity,code:row.code});
        const boundedDownload=async(url,dest,sig,limit)=>{
          await download(url,dest,sig,limit);
          if(resourcePlan){
            const probe=JSON.parse(await run('ffprobe',['-v','error','-show_entries','format=duration','-of','json',dest],sig));
            const duration=Number(probe.format?.duration);
            assert.ok(Number.isFinite(duration)&&duration>0&&duration<=resourcePlan.maximumDuration,'Source needs a larger duration working-space reservation');
          }
        };
        const track=await extractTrack(row.metadata,folder,signal,{downloadVideo:(url,dest,sig)=>boundedDownload(url,dest,sig,resourcePlan?.videoBytes||100*1024*1024),downloadAudio:(url,dest,sig)=>boundedDownload(url,dest,sig,25*1024*1024)});
        if(resourcePlan)assert.ok(track.bytes<=resourcePlan.maximumAudioBytes,'AAC output exceeded its working-space reservation');
        if (!meetsDurationMinimum(withCreatorPolicy(track, username))) {
          await rpc('duration-excluded',{...identity,code:row.code,duration:track.duration});
          record.excluded.push({code:row.code,duration:track.duration});
        } else {
          assert.ok(track.audio&&track.video&&track.artwork);
          const videoFile=path.join(folder,track.video),videoInfo=await stat(videoFile);
          if(videoInfo.size>50*1024*1024){
            const audioFile=path.join(folder,track.audio);
            const audioHash=()=>createHash('sha256').update(fs.readFileSync(audioFile)).digest('hex');
            const beforeAudioHash=audioHash();
            const probe=async file=>JSON.parse(await run('ffprobe',['-v','error','-show_entries','format=duration:stream=codec_type,codec_name,width,height,pix_fmt:stream_side_data=rotation','-of','json',file],signal));
            const before=await probe(videoFile),duration=Number(before.format?.duration);
            assert.ok(Number.isFinite(duration)&&duration>0);
            const rate=Math.floor(40*1024*1024*8/duration),compressed=path.join(folder,'compressed.pending.mp4');
            // Long Reels can need more than the normal 90-second command budget
            // when compression shares CPU with an active native build.
            await run('ffmpeg',['-v','error','-nostdin','-y','-i',videoFile,'-map','0:v:0','-an','-vf','scale=1280:1280:force_original_aspect_ratio=decrease:force_divisible_by=2,setsar=1','-c:v','libx264','-preset','veryfast','-crf','23','-maxrate',String(rate),'-bufsize',String(rate*2),'-threads','2','-pix_fmt','yuv420p','-map_metadata','-1','-metadata:s:v:0','rotate=0','-movflags','+faststart',compressed],signal,{timeoutMs:300000});
            const after=await probe(compressed),size=(await stat(compressed)).size;
            const stream=after.streams?.find(x=>x.codec_type==='video');
            assert.ok(size>0&&size<=50*1024*1024&&Math.abs(Number(after.format?.duration)-duration)<=.15
              &&stream?.codec_name==='h264'&&!after.streams.some(x=>x.codec_type==='audio')
              &&!stream.side_data_list?.some(x=>Number(x.rotation||0)!==0)&&audioHash()===beforeAudioHash);
            record.videoCompression[row.code]={inputBytes:videoInfo.size,outputBytes:size,inputDuration:duration,outputDuration:Number(after.format.duration),width:stream.width,height:stream.height,audioUnchanged:true,checkedAt:new Date().toISOString()};
            await rename(compressed,videoFile);await persist();
          }
          await uploadProcessed(track,folder,uploads,{signal,fetcher:(url,options)=>fetch(url,{...options,headers:{...options.headers,Connection:'close'}})});
          record.prepared[row.code]={id:row.code,duration:track.duration,bytes:track.bytes,color:track.color,artworkSource:track.artworkSource,uploadedAt:new Date().toISOString()};
          await persist();
          if (leaseError) throw leaseError;
          await rpc('publish',{...identity,code:row.code,track});record.published.push(row.code);
        }
        console.log(JSON.stringify({username,done:record.published.length+record.excluded.length,total:candidates.length,published:record.published.length,short:record.excluded.length,code:row.code}));
      } catch (error) {
        const current=ok(await client.from('cl_sync_candidates').select('status').eq('username',username).eq('code',row.code).single());
        if(current.status==='published') record.published.push(row.code);
        else {
          record.errors.push({code:row.code,message:safeSyncError(error)});
          if(current.status==='eligible')await rpc('candidate-failed',{...identity,code:row.code,message:safeSyncError(error)});
          throw error;
        }
      } finally {
        await rm(folder,{recursive:true,force:true});releaseDisk();
        if(adaptiveDisk)record.diskReservations={maximumActive:diskBudget.maximumActive,maximumReservedBytes:diskBudget.maximumReserved,minimumFreeReserveBytes:diskBudget.keepFree};
        await persist();
      }
      } finally {inFlight--;}
    }};
    let firstFailure;
    await Promise.allSettled(Array.from({length:record.concurrency},()=>worker().catch(error=>{
      // A sibling waiting for disk space can stop later but appear first in
      // Promise.allSettled's input order. Preserve the failure that caused it.
      if(!firstFailure){firstFailure={error};record.failure={at:new Date().toISOString(),message:safeSyncError(error)};}
      stopping=true;throw error;
    })));
    if(firstFailure)throw firstFailure.error;
    const final=await candidateRows('code,status,last_error');
    assert.equal(final.length,audit.reels.length);assert.ok(final.every(x=>!x.last_error));
    const deferred=final.filter(x=>x.status==='eligible').map(x=>x.code);
    if(deferred.length)assert.equal(previouslyPublished+record.published.length,maximumTracks,'Unprocessed songs remain before the requested cap');
    profile=await getHostedProfile(client,username);verifyProfileShape(profile,username,{allowStaged:true});
    assert.ok(profile.tracks.length<=maximumTracks,'Import exceeded the requested cap');
    const mediaFiles=await verifyHostedMedia(client,profile);
    if (leaseError) throw leaseError;
    // Fetch again after media checks so owner edits remain authoritative.
    const fresh=await getHostedProfile(client,username);
    assert.deepEqual(fresh.tracks.map(t=>t.id),profile.tracks.map(t=>t.id));
    verifyProfileShape(fresh,username,{allowStaged:true});
    ok(await client.rpc('sf_api',{action:'import',actor:username,payload:{...fresh,reviewOnly:false,updatedAt:new Date().toISOString()}}));
    state.import.complete=true;state.import.completedAt=new Date().toISOString();state.import.initialMediaVerified=mediaFiles;
    if(Number.isFinite(maximumTracks))state.import.selection={...state.import.selection,ranking:'verified likes descending',selectedTracks:fresh.tracks.length,deferredCodes:deferred};
    console.log(JSON.stringify({username,public:true,tracks:fresh.tracks.length,mediaFiles,temporaryFilesRemoved:true}));
  } finally {
    clearInterval(heartbeat);record.finishedAt=new Date().toISOString();await persist();await rpc('finish',identity);
  }
  if(Number.isFinite(maximumTracks)&&state.import.complete){
    // Keep the remaining backlog on hold so scheduled sync cannot silently
    // expand a profile beyond the user's explicitly requested selection.
    const held=ok(await client.from('cl_sync_sources').update({enabled:false}).eq('username',username).eq('enabled',true).is('lease',null).is('job',null).select('username'));
    assert.equal(held.length,1,'Source changed before applying the requested cap');
    const fresh=await getHostedProfile(client,username);
    ok(await client.from('cl_sync_events').insert({username,kind:'operator-import-limit',detail:{maximumTracks,selectedTracks:fresh.tracks.length,ranking:'likes',remainingCandidatesHeld:true}}));
    state.import.selection.automaticImportHeld=true;await persist();
  }
}));
