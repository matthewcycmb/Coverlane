// Complete public-browser discovery; no provider run or billing is invented.
import fs from 'node:fs';
import {setTimeout as delay} from 'node:timers/promises';
import {InstagramBrowser} from '../server/instagram.mjs';
import {parseProfile} from '../server/domain.mjs';
import {readState,withOutreachLock} from '../server/creator-outreach.mjs';
import {safeSyncError} from '../server/cloud-sync-worker.mjs';

if(!process.argv[2]||process.argv.includes('--help')){
  console.log('Usage: npm run outreach:browser-discover -- <Instagram URL or username>\nUses the connected Kimi Chrome browser. Existing audits are preserved, never overwritten.');
  process.exit(process.argv.includes('--help')?0:1);
}
const username=parseProfile(process.argv[2]),dir=`.data/outreach/${username}`;
await withOutreachLock('.data/outreach/.browser-discovery',()=>withOutreachLock(dir,async()=>{
 const state=await readState(dir);
 if(state.stage==='cancelled'||state.import?.cancelled)throw Error('This creator was cancelled; inspect the saved cancellation first');
 if(fs.existsSync(`${dir}/browser-discovery.json`))throw Error('Existing discovery requires explicit inspection/resumption, not overwrite');
 const signal=AbortSignal.timeout(60*60000);
 const browser=new InstagramBrowser(`coverlane-operator-discover-${username}`,{signal});
 const receipt={kind:'public-browser-reels',username,startedAt:new Date().toISOString(),complete:false,discovered:0,reels:[],errors:[]};
 const save=()=>{fs.writeFileSync(`${dir}/browser-discovery.pending.json`,JSON.stringify(receipt,null,2),{mode:0o600});fs.renameSync(`${dir}/browser-discovery.pending.json`,`${dir}/browser-discovery.json`);};
 let currentCode;
 try{
  const found=await browser.discover(username,count=>{receipt.discovered=count;receipt.reels=[...browser.discoveredMedia.values()];save();console.log(JSON.stringify({username,discovered:count,cached:receipt.reels.length}));},{minimumLikes:0,profileUserId:state.import?.profileUserId});
  receipt.profile=found;
  const expected=new Set(found.codes),known=new Set(receipt.reels.map(r=>r.code));
  for(const media of browser.discoveredMedia.values())if(expected.has(media.code)&&!known.has(media.code)){receipt.reels.push(media);known.add(media.code);}
  save();
  if(!found.complete)throw Error(found.note||'Full Reel history could not be confirmed');
  for(const code of found.codes){
   currentCode=code;if(receipt.reels.some(r=>r.code===code))continue;
   const wasCached=browser.discoveredMedia.has(`${username}:${code}`);
   receipt.reels.push(await browser.media(username,code));save();
   if(!wasCached)await delay(850,undefined,{signal});
  }
  if(new Set(receipt.reels.map(r=>r.code)).size!==found.codes.length)throw Error('Discovery/media count mismatch');
  receipt.complete=true;receipt.completedAt=new Date().toISOString();save();
  console.log(JSON.stringify({username,complete:true,reels:receipt.reels.length,name:found.name}));
 }catch(error){receipt.errors.push({at:new Date().toISOString(),...(currentCode?{code:currentCode}:{}),message:safeSyncError(error)});save();console.error(safeSyncError(error));process.exitCode=1;}
 finally{await browser.close();}
}));
