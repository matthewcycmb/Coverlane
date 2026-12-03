import { readFileSync as read, writeFileSync as write, existsSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';
const project='ouofneypzbgrshoeaofx', file='.data/private/coverlane-music-deployment.json';
const state=existsSync(file)?JSON.parse(read(file)):{};
const token=read('.data/private/coverlane-apify-token','utf8').trim();
const workerFile='.data/private/coverlane-music-worker-token';
if(!existsSync(workerFile))write(workerFile,randomBytes(32).toString('hex'),{mode:0o600});
const worker=read(workerFile,'utf8').trim(), url=`https://${project}.supabase.co/functions/v1/music-analysis`;
const save=()=>write(file,JSON.stringify(state,null,2),{mode:0o600});
async function api(route,method='GET',body){const r=await fetch('https://api.apify.com/v2/'+route,{method,headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:body&&JSON.stringify(body),signal:AbortSignal.timeout(60000)}); const d=await r.json();if(!r.ok)throw Error(`Apify ${r.status}`);return d.data;}
function cli(args){const r=spawnSync('supabase',args,{stdio:'inherit',timeout:180000});if(r.status)throw Error('Deploy failed');}
const mode=process.argv[2];
if(mode==='gateway'){
 const env='.data/private/coverlane-music.env';write(env,`COVERLANE_MUSIC_WORKER_TOKEN=${worker}\n`,{mode:0o600});
 cli(['secrets','set','--env-file',env,'--project-ref',project]);
 cli(['functions','deploy','music-analysis','recommendations','--project-ref',project,'--use-api']);
}else if(mode==='worker'){
 const usage=await api('users/me/usage/monthly');if(usage.totalUsageCreditsUsdAfterVolumeDiscount>3.90)throw Error('Free-credit headroom too small; no build started');
 const version={versionNumber:'0.0',sourceType:'SOURCE_FILES',buildTag:'latest',applyEnvVarsToBuild:false,sourceFiles:[{name:'Dockerfile',format:'TEXT',content:read('cloud/music-analysis/Dockerfile','utf8')},{name:'cloud/music-analysis/main.py',format:'TEXT',content:read('cloud/music-analysis/main.py','utf8')}],envVars:[{name:'COVERLANE_MUSIC_URL',value:url,isSecret:false},{name:'COVERLANE_MUSIC_WORKER_TOKEN',value:worker,isSecret:true}]};
 if(!state.actorId){const a=await api('acts','POST',{name:'coverlane-music-analysis',title:'Coverlane private music analysis',isPublic:false,actorPermissionLevel:'FULL_PERMISSIONS',versions:[version],defaultRunOptions:{build:'latest',timeoutSecs:900,memoryMbytes:4096,restartOnError:false}});state.actorId=a.id;save();}
 else await api(`acts/${state.actorId}/versions/0.0`,'PUT',version);
 const b=await api(`acts/${state.actorId}/builds?version=0.0&tag=latest&memory=4096`,'POST');state.buildId=b.id;save();console.log({buildId:b.id,status:b.status});
}else if(mode==='status'){
 for(const [kind,id] of [['builds',state.buildId],['runs',state.runId]])if(id){const d=await api(`actor-${kind}/${id}`);console.log({kind,id,status:d.status,cost:d.usageTotalUsd,message:d.statusMessage});}
 const u=await api('users/me/usage/monthly');console.log({monthlyUsage:u.totalUsageCreditsUsdAfterVolumeDiscount});
}else if(mode==='run'){
 await api(`acts/${state.actorId}`,'PUT',{actorPermissionLevel:'FULL_PERMISSIONS'});
 const u=await api('users/me/usage/monthly');if(u.totalUsageCreditsUsdAfterVolumeDiscount>3.90)throw Error('Free-credit guard');
 const r=await api(`acts/${state.actorId}/runs?timeout=900&memory=4096&maxTotalChargeUsd=0.05`,'POST',{});state.runId=r.id;save();console.log({runId:r.id,status:r.status});
}else if(mode==='schedule'){
 const spec={name:'coverlane-music-analysis',isEnabled:true,isExclusive:true,cronExpression:'41 4 * * *',timezone:'UTC',notifications:{email:false},actions:[{type:'RUN_ACTOR',actorId:state.actorId,runInput:{body:'{}',contentType:'application/json'},runOptions:{build:'latest',timeoutSecs:900,memoryMbytes:4096,maxTotalChargeUsd:0.05,restartOnError:false}}]};
 const s=await api(state.scheduleId?`schedules/${state.scheduleId}`:'schedules',state.scheduleId?'PUT':'POST',spec);state.scheduleId=s.id;save();console.log({scheduleId:s.id,enabled:s.isEnabled});
}else throw Error('Use gateway, worker, status, run, schedule');
