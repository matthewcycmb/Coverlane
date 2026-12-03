// Read-only workstation checks. Never creates an import, provider run or email.
import fs from 'node:fs';
import path from 'node:path';
import {homedir,tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {statfs} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';

export const PRIVATE_FILES=['songify-supabase-keys.json','coverlane-apify-token','coverlane-sync-worker-token','coverlane-sync-deployment.json','cloud-reel-sync.enabled'];
export function inspectPrivateConfiguration(root){
 const checks=[];
 for(const name of PRIVATE_FILES){
  const file=path.join(root,'.data/private',name);
  if(!fs.existsSync(file)){checks.push({check:name,status:'missing',detail:'Restore from the private handoff archive; do not generate replacement production credentials.'});continue;}
  const stats=fs.statSync(file);let valid=stats.isFile()&&stats.size>0;
  try{
   if(name==='songify-supabase-keys.json')valid=JSON.parse(fs.readFileSync(file,'utf8')).some(k=>k.name==='service_role'&&typeof k.api_key==='string'&&k.api_key.length>30);
   if(name==='coverlane-sync-deployment.json')valid=typeof JSON.parse(fs.readFileSync(file,'utf8')).actorId==='string';
  }catch{valid=false;}
  checks.push({check:name,status:!valid?'invalid':stats.mode&0o077?'permissions':'ok',...(stats.mode&0o077?{detail:'Set owner-only permissions (chmod 600).'}:{})});
 }
 return checks;
}
export function findStaleAttachmentPaths(root){
 const directory=path.join(root,'.data/outreach'),result=[];
 if(!fs.existsSync(directory))return result;
 for(const entry of fs.readdirSync(directory,{withFileTypes:true})){
  if(!entry.isDirectory()||entry.name.startsWith('.'))continue;
  const file=path.join(directory,entry.name,'state.json');if(!fs.existsSync(file))continue;
  const state=JSON.parse(fs.readFileSync(file,'utf8'));
  if((state.attachments||[]).some(a=>path.isAbsolute(a.path||'')&&!fs.existsSync(a.path)))result.push(entry.name);
 }
 return result;
}
export async function main(args=process.argv.slice(2)){
 if(args.includes('--help')){console.log('npm run outreach:doctor [-- --live]\nChecks local tools, private configuration, restored state, and Kimi. --live adds read-only production catalog/sync checks. No billing or mutations.');return;}
 const root=process.cwd(),checks=[];
 if(!fs.existsSync(path.join(root,'server/outreach-hosted.mjs')))throw Error('Run from the Coverlane repository root.');
 checks.push({check:'Node.js',status:Number(process.versions.node.split('.')[0])>=24?'ok':'missing',detail:process.versions.node});
 for(const tool of ['ffmpeg','ffprobe']){const r=spawnSync(tool,['-version'],{encoding:'utf8',timeout:5000});checks.push({check:tool,status:r.status===0?'ok':'missing'});}
 const free=await statfs(tmpdir()),freeMiB=Math.floor(free.bavail*free.bsize/1024/1024);
 checks.push({check:'Temporary disk space',status:freeMiB>=2048?'ok':'warning',detail:`${freeMiB} MiB free; aim for at least 2 GiB. Transfers enforce a separate bounded reserve.`});
 checks.push(...inspectPrivateConfiguration(root));
 const browser=spawnSync(path.join(homedir(),'.kimi-webbridge/bin/kimi-webbridge'),['status'],{encoding:'utf8',timeout:10000});
 let connected=false;try{const status=JSON.parse(browser.stdout);connected=status.running===true&&status.extension_connected===true;}catch{}
 checks.push({check:'Kimi Chrome connection',status:connected?'ok':'warning',detail:connected?'Connected':'Open Chrome with the Kimi extension; follow the installed kimi-webbridge skill if disconnected.'});
 const stateRoot=path.join(root,'.data/outreach'),states=fs.existsSync(stateRoot)?fs.readdirSync(stateRoot,{withFileTypes:true}).filter(e=>e.isDirectory()&&fs.existsSync(path.join(stateRoot,e.name,'state.json'))).length:0;
 checks.push({check:'Outreach history',status:states?'ok':'warning',detail:`${states} creator checkpoints. Restore previous history before outreach to avoid duplicate drafts.`});
 const stale=findStaleAttachmentPaths(root);checks.push({check:'Attachment paths',status:stale.length?'warning':'ok',detail:stale.length?`Relocate verified local attachment paths for: ${stale.join(', ')}`:'No missing absolute attachment paths.'});
 if(args.includes('--live')){
  try{
   const {hostedClient,CATALOG}=await import('../server/outreach-hosted.mjs'),client=hostedClient();
   const health=await client.rpc('cl_sync_api',{action:'health',payload:{}});if(health.error)throw Error('Authenticated sync health unavailable');
   const r=await fetch(`${CATALOG}/api/library`,{signal:AbortSignal.timeout(30000)});if(!r.ok)throw Error('Public catalog unavailable');
   const data=await r.json();if(!Array.isArray(data.playlists))throw Error('Public catalog shape mismatch');
   checks.push({check:'Hosted catalog and operator access',status:'ok',detail:`${data.playlists.length} creator playlists; shared backend reached without an import or paid provider request.`});
  }catch{checks.push({check:'Hosted catalog and operator access',status:'missing',detail:'Could not verify access; check restored credentials and connectivity. No mutations attempted.'});}
 }
 console.table(checks);
 if(checks.some(c=>['missing','invalid','permissions'].includes(c.status)))process.exitCode=1;
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))await main();
