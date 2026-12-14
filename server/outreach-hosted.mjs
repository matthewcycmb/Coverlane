import { readFileSync } from 'node:fs';
import { readFile, writeFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { createClient } from '@supabase/supabase-js';
import { PublicReelProvider } from './public-reel-provider.mjs';
import { parseProfile, assertMediaUrl } from './domain.mjs';
import { download, run } from './media.mjs';
import { digest, profileLink, saveState, verifyProfileShape } from './creator-outreach.mjs';
import { checkSyncCredit } from './cloud-sync-worker.mjs';

export const BACKEND = 'https://ouofneypzbgrshoeaofx.supabase.co';
export const CATALOG = `${BACKEND}/functions/v1/songify`;
const ok = response => { if (response.error) throw response.error; return response.data; };
const terminal = status => ['SUCCEEDED','FAILED','TIMED-OUT','ABORTED'].includes(status);
export function hostedClient() {
  const key = JSON.parse(readFileSync('.data/private/songify-supabase-keys.json')).find(k => k.name === 'service_role').api_key;
  return createClient(BACKEND, key, { auth: { persistSession: false, autoRefreshToken: false } });
}
export async function getHostedProfile(client, username) {
  const row = ok(await client.from('sf_creators').select('data,deleting').eq('username', username).maybeSingle());
  if (row?.deleting) throw new Error('Creator deletion is in progress.');
  const removed = ok(await client.from('sf_deleted_creators').select('username_hash').eq('username_hash', digest(username)));
  if (removed.length) throw new Error('This creator was removed. Do not reimport or contact them automatically.');
  return row?.data;
}

// Persist every run ID before polling, and fail closed after ambiguous starts.
// No creator passwords or browser cookies are used by this import path.
export async function storePublicAvatar(client, raw, username) {
  const avatar=`${username}-avatar.jpg`,temp=await mkdtemp(path.join(tmpdir(),'coverlane-avatar-'));
  try {
    await download(assertMediaUrl(raw.profilePicUrlHD || raw.profilePicUrl),path.join(temp,'source'),AbortSignal.timeout(45000),10*1024*1024);
    await run('ffmpeg',['-y','-v','error','-i',path.join(temp,'source'),'-vf','scale=600:600:force_original_aspect_ratio=increase,crop=600:600','-frames:v','1',path.join(temp,'avatar.jpg')]);
    ok(await client.storage.from('songify-media').upload(avatar,await readFile(path.join(temp,'avatar.jpg')),{contentType:'image/jpeg',upsert:true,cacheControl:'31536000'}));
    return avatar;
  } finally {await rm(temp,{recursive:true,force:true});}
}

export async function ensureHostedCreator(username, dir, state, {
  client=hostedClient(), log=console.log, provider:injectedProvider, workerActorId,
  sleep=delay, storeAvatar=storePublicAvatar, verifyMedia=verifyHostedMedia,
  stageOnly=false,
}={}) {
  username = parseProfile(username);
  let profile = await getHostedProfile(client, username);
  if (profile && !profile.reviewOnly) return profile;
  const provider = injectedProvider || new PublicReelProvider({ token:readFileSync('.data/private/coverlane-apify-token','utf8').trim() });
  workerActorId ||= JSON.parse(readFileSync('.data/private/coverlane-sync-deployment.json','utf8')).actorId;
  const api = async (route, body) => (await provider.api(route, body ? { method:'POST', body:JSON.stringify(body) } : {})).data;
  state.import ||= {};
  const approvedLimit=state.import.creditApproval?.maxMonthlyUsageUsd;
  if(approvedLimit!==undefined&&(!Number.isFinite(approvedLimit)||approvedLimit<4.50||approvedLimit>4.90)) throw new Error('Invalid approved free-credit ceiling.');
  const workerCap=approvedLimit===undefined?0.10:0.04;
  const save = () => saveState(dir, state);
  const budget = async cap => {
    // The backend's expiring allowance is shared by scheduled sync, follower
    // checks and manual imports. A local checkpoint cannot grant more credit.
    const [health, limits] = await Promise.all([
      client.rpc('cl_sync_api', { action:'health', payload:{} }).then(ok),
      api('users/me/limits'),
    ]);
    checkSyncCredit({ ...health, maxRunCharge:cap }, limits);
  };
  const wait = async id => {
    for (let i=0;i<360;i++) {
      const status = await api(`actor-runs/${id}`);
      if (terminal(status.status)) return status;
      if (i%6===0) log(`${username}: cloud import ${status.status.toLowerCase()}`);
      await sleep(10000);
    }
    throw new Error('Cloud import is still running; rerun this command to resume.');
  };
  if (!profile) {
    const key = 'profileRun';
    if (!state.import[key]) {
      if (state.import.profileStarting) throw new Error('Profile lookup start needs reconciliation in Apify; do not create another run.');
      await budget(0.02);
      const reservation = ok(await client.rpc('cl_outreach_reserve', { target:username, request_key:`outreach:${username}:profile`, amount:0.02 }));
      state.import.profileReservation=reservation; state.import.profileStarting=true; await save();
      const started = await api('acts/apify~instagram-profile-scraper/runs?timeout=300&memory=512&maxTotalChargeUsd=0.02&forcePermissionLevel=LIMITED_PERMISSIONS', { usernames:[username], includeAboutSection:false });
      state.import[key]=started.id; delete state.import.profileStarting; await save();
    }
    const result = await wait(state.import[key]);
    ok(await client.from('cl_sync_spend').update({ provider_run:result.id, amount:Number(result.usageTotalUsd || 0), settled:true }).eq('id',state.import.profileReservation));
    if (result.status!=='SUCCEEDED') throw new Error(`Profile lookup ${result.status}; inspect the saved run before retrying.`);
    const items = await provider.api(`datasets/${result.defaultDatasetId}/items?clean=true&limit=2`);
    const raw = items[0];
    if (items.length!==1 || raw?.error || raw.username?.toLowerCase()!==username || raw.isPrivate) throw new Error('The public Instagram profile is unavailable or private.');
    if (/^[1-9]\d*$/.test(String(raw.id))) state.import.profileUserId=String(raw.id);
    const avatar=await storeAvatar(client,raw,username);
    profile={username,source:'instagram',name:raw.fullName || username,biography:raw.biography || '',avatar,
      followers:new Intl.NumberFormat('en',{notation:'compact',maximumFractionDigits:1}).format(raw.followersCount || 0),
      tracks:[],reviewOnly:true,createdAt:new Date().toISOString(),updatedAt:new Date().toISOString(),sync:{enabled:true,mode:'auto_songs'}};
    // Record ownership of this staging operation before the catalog mutation so
    // a process interruption can resume without exposing an unrelated profile.
    state.import.createdProfile=true;await save();
    ok(await client.rpc('sf_api',{action:'import',actor:username,payload:profile}));
    await writeFile(path.join(dir,'public-contact-evidence.json'),JSON.stringify({username,biography:raw.biography,businessEmail:raw.businessEmail,publicEmail:raw.publicEmail,checkedAt:new Date().toISOString()},null,2),{mode:0o600});
    await save();
  }
  // Don't make an unrelated review-only profile public just because a link was supplied.
  if (!state.import.createdProfile) throw new Error('This profile is withheld from publication. Review its status before outreach.');
  ok(await client.from('cl_sync_sources').upsert({username},{onConflict:'username',ignoreDuplicates:true}));
  // Operator browser imports need the private profile, but must not start a
  // second, paid full-history discovery or cloud media run.
  if (stageOnly) return profile;
  if (!state.import.discovery) {
    await budget(1.35);
    const reservation=ok(await client.rpc('cl_outreach_reserve',{target:username,request_key:`outreach:${username}:history`,amount:1.35}));
    state.import.discovery={kind:'discover',since:'1970-01-01T00:00:00Z',limit:500,codes:[],startedAt:new Date().toISOString(),reservation,maxCharge:1.35}; await save();
  }
  const preserveDiscoveryRun=async()=>{
    if(state.import.discovery.runId) return;
    const spend=ok(await client.from('cl_sync_spend').select('provider_run').eq('id',state.import.discovery.reservation).single());
    if(spend.provider_run&&!spend.provider_run.startsWith('outreach:')) {state.import.discovery.runId=spend.provider_run;await save();}
  };
  // A failed media batch can still have completed (and paid for) discovery.
  // Recover that run before surfacing the failure, including older checkpoints.
  await preserveDiscoveryRun();
  for(let batch=0;batch<100;batch++) {
    let source=ok(await client.from('cl_sync_sources').select('*').eq('username',username).single());
    if(state.import.workerRun) {
      const result=await wait(state.import.workerRun);
      state.import.workerRuns ||= []; state.import.workerRuns.push({id:result.id,status:result.status});
      delete state.import.workerRun; await save();
      await preserveDiscoveryRun();
      if(result.status!=='SUCCEEDED') throw new Error(`Media import ${result.status}. Saved tracks are retained; check source errors before resuming.`);
      source=ok(await client.from('cl_sync_sources').select('*').eq('username',username).single());
    }
    if(source.lease_until&&Date.parse(source.lease_until)>Date.now()) throw new Error('The cloud worker is processing this creator. Resume when it finishes.');
    // Capture the upstream run from the live job or its settled reservation.
    await preserveDiscoveryRun();
    const candidates=ok(await client.from('cl_sync_candidates').select('status,last_error,code').eq('username',username));
    if(candidates.some(c=>c.last_error)) throw new Error('Some media files need retrying. No outreach draft will be prepared yet.');
    if(source.last_error) throw new Error(`Initial discovery is incomplete: ${source.last_error}`);
    if(source.last_success_at&&!source.job&&candidates.length&&!candidates.some(c=>c.status==='eligible')) {
      // Check the immutable provider result ourselves before making a staged
      // profile public. A stale worker must not turn a capped scan into a
      // successful outreach import. Supplying the saved run never starts a scan.
      const discovery=state.import.discovery;
      if(!discovery.runId) throw new Error('Initial discovery has no saved provider run to verify.');
      const audit=await provider.scrape({username,since:discovery.since,limit:discovery.limit,
        maxCharge:discovery.maxCharge,runId:discovery.runId,attemptStartedAt:discovery.attemptStartedAt});
      state.import.discoveryAudit={runId:discovery.runId,complete:audit.complete,
        reels:audit.reels.length,cost:audit.cost,checkedAt:new Date().toISOString()};await save();
      if(!audit.complete) throw new Error('Initial discovery is incomplete: independent provider verification found a capped or partial scan.');
      const observed=new Set(candidates.map(c=>c.code));
      if(audit.reels.some(r=>!observed.has(r.code))) throw new Error('Initial discovery contains Reels that the worker has not processed yet.');
      profile=await getHostedProfile(client,username);
      verifyProfileShape(profile,username,{allowStaged:true});
      await verifyMedia(client,profile);
      ok(await client.rpc('sf_api',{action:'import',actor:username,payload:{...profile,reviewOnly:false,updatedAt:new Date().toISOString()}}));
      state.import.complete=true; state.import.completedAt=new Date().toISOString(); await save();
      return {...profile,reviewOnly:false};
    }
    if(state.import.workerStarting) throw new Error('Cloud worker start needs reconciliation in Apify; do not create another run.');
    // Replay a completed discovery to drain the next ten media candidates.
    // Its single reservation/run is reused, so metadata is not billed again.
    if(!source.job) {
      const changed=ok(await client.from('cl_sync_sources').update({job:state.import.discovery,retry_after:new Date().toISOString()}).eq('username',username).is('job',null).is('lease',null).select('username'));
      if(changed.length!==1) throw new Error('Another worker claimed the creator; resume later.');
    }
    await budget(workerCap);
    state.import.workerStarting=true; await save();
    const result=await api(`acts/${workerActorId}/runs?timeout=3600&memory=2048&maxTotalChargeUsd=${workerCap}`,{username,maxCreators:1});
    state.import.workerRun=result.id; delete state.import.workerStarting; await save();
    log(`${username}: importing media in the cloud`);
  }
  throw new Error('Import batch bound reached. Rerun to continue the saved job.');
}

export async function verifyHostedMedia(client, profile, { fetcher=fetch }={}) {
  const files=[{file:profile.avatar,kind:'image'},...profile.tracks.flatMap(t=>[{file:t.audio,kind:'audio'},{file:t.video,kind:'video'},{file:t.artwork,kind:'image'}])];
  let verified=0;
  for(let start=0;start<files.length;start+=100) {
    const batch=files.slice(start,start+100);
    const signed=ok(await client.storage.from('songify-media').createSignedUrls(batch.map(x=>x.file),600));
    const urls=new Map(signed.map(s=>[s.path,s.signedUrl]));let cursor=0;
    await Promise.all(Array.from({length:4},async()=>{while(cursor<batch.length){
      const item=batch[cursor++];
      if(!urls.get(item.file)) throw new Error(`Missing ${item.kind} file`);
      const r=await fetcher(urls.get(item.file),{headers:{Range:'bytes=0-127'},signal:AbortSignal.timeout(30000)});
      if(r.status!==206) {await r.body?.cancel();throw new Error(`Media range check failed (${r.status}).`);}
      const bytes=Buffer.from(await r.arrayBuffer());
      const type=r.headers.get('content-type') || '';
      if(bytes.length!==128||!type.startsWith(`${item.kind}/`)||(item.kind==='image'?!(bytes[0]===255&&bytes[1]===216):bytes.toString('ascii',4,8)!=='ftyp')) throw new Error('Invalid media content.');
      verified++;
    }}));
  }
  return verified;
}

export async function verifyPublicCreator(username,{client=hostedClient(),fetcher=fetch}={}) {
  const response=await fetcher(`${CATALOG}/api/playlists/${username}`,{signal:AbortSignal.timeout(30000)});
  if(!response.ok) throw new Error(`Profile is not publicly available (${response.status}).`);
  const profile=await response.json();verifyProfileShape(profile,username);
  const mediaFiles=await verifyHostedMedia(client,profile,{fetcher});
  const url=profileLink(username),page=await fetcher(url,{signal:AbortSignal.timeout(30000)});
  if(!page.ok) throw new Error(`Preview link failed (${page.status}).`);
  const html=await page.text();
  if(!html.includes(profile.username)||!html.includes(profile.tracks[0].id)) throw new Error('Website preview does not contain the imported songs.');
  const library=await fetcher(`${CATALOG}/api/library`,{signal:AbortSignal.timeout(30000)});
  if(!library.ok) throw new Error('Mobile catalog is unavailable.');
  const rows=(await library.json()).playlists.filter(p=>p.username===username);
  if(rows.length!==1||rows[0].tracks.length!==profile.tracks.length) throw new Error('Mobile and public profile catalogs disagree.');
  return {profile,verification:{checkedAt:new Date().toISOString(),tracks:profile.tracks.length,mediaFiles,profileUrl:url,catalog:true}};
}
