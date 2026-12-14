// Narrow deployment for direct uploads. No creator imports, outreach, schedules
// for Instagram, or iOS builds are started by this script.
import { readFileSync,writeFileSync,existsSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';
const privateDir='.data/private', project='ouofneypzbgrshoeaofx';
const stateFile=`${privateDir}/coverlane-upload-deployment.json`;
const state=existsSync(stateFile)?JSON.parse(readFileSync(stateFile)):{};
// Keep the existing Instagram worker's credentials/account unchanged.
const token=readFileSync(`${privateDir}/coverlane-upload-apify-token`,'utf8').trim();
const secretFile=`${privateDir}/coverlane-upload-worker-token`;
if(!existsSync(secretFile))writeFileSync(secretFile,randomBytes(32).toString('hex'),{mode:0o600});
const secret=readFileSync(secretFile,'utf8').trim();
const url=`https://${project}.supabase.co/functions/v1/cover-upload`;
const save=()=>writeFileSync(stateFile,JSON.stringify(state,null,2),{mode:0o600});
async function api(route,method='GET',body){
 const r=await fetch(`https://api.apify.com/v2/${route}`,{method,headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:body&&JSON.stringify(body),signal:AbortSignal.timeout(60000)});
 const data=await r.json();if(!r.ok)throw new Error(`Worker provider ${r.status}: ${data.error?.message||'request failed'}`);return data.data;
}
function database(sql){
 const r=spawnSync('psql',[readFileSync('supabase/.temp/pooler-url','utf8').trim(),'-X','-q','-v','ON_ERROR_STOP=1'],{env:{...process.env,PGPASSWORD:readFileSync(`${privateDir}/songify-supabase-database-password`,'utf8').trim(),PGSSLMODE:'require',PGCONNECT_TIMEOUT:'10'},input:sql,encoding:'utf8',timeout:90000});
 if(r.status)throw new Error(r.stderr||'Database operation failed');return r.stdout;
}
const cli=args=>{const r=spawnSync('supabase',args,{stdio:'inherit',timeout:180000});if(r.status)throw new Error('Backend deployment failed');};
const mode=process.argv[2];
if(mode==='database'){
 const version=process.argv.includes('--cleanup')?'20261208183000':process.argv.includes('--privileges')?'20261208180000':process.argv.includes('--limits')?'20261208173000':'20261208170000';
 const migrationName=process.argv.includes('--cleanup')?'cover_upload_cleanup':process.argv.includes('--privileges')?'cover_upload_rpc_privileges':process.argv.includes('--limits')?'cover_upload_storage_limit':'creator_cover_uploads';
 const existing=database(`select exists(select 1 from supabase_migrations.schema_migrations where version='${version}');`);
 if(/\bt\b/.test(existing))console.log('Upload schema already installed.');
 else{database(`begin;set local statement_timeout='30s';set local lock_timeout='3s';${readFileSync(`supabase/migrations/${version}_${migrationName}.sql`,'utf8')}\ninsert into supabase_migrations.schema_migrations(version) values('${version}');commit;`);console.log('Verified upload schema deployed.');}
}else if(mode==='worker'){
 const usage=await api('users/me/usage/monthly');
 if(usage.totalUsageCreditsUsdAfterVolumeDiscount>=9.90)throw new Error('Existing provider credit is too low for a bounded worker build.');
 const files=['cloud/cover-upload/main.mjs','server/cover-upload-media.mjs','server/media.mjs','server/colors.mjs','server/domain.mjs','server/video-container.mjs','supabase/functions/_shared/catalog.mjs'];
 const sourceFiles=[{name:'Dockerfile',format:'TEXT',content:readFileSync('cloud/cover-upload/Dockerfile','utf8')},...files.map(name=>({name,format:'TEXT',content:readFileSync(name,'utf8')}))];
 const version={versionNumber:'0.0',sourceType:'SOURCE_FILES',sourceFiles,buildTag:'latest',applyEnvVarsToBuild:false,envVars:[{name:'COVERLANE_UPLOAD_URL',value:url,isSecret:false},{name:'COVERLANE_UPLOAD_WORKER_TOKEN',value:secret,isSecret:true}]};
 if(!state.actorId){const a=await api('acts','POST',{name:'coverlane-cover-uploads',title:'Coverlane creator video processing',isPublic:false,actorPermissionLevel:'LIMITED_PERMISSIONS',versions:[version],defaultRunOptions:{build:'latest',timeoutSecs:1200,memoryMbytes:1024,restartOnError:false}});state.actorId=a.id;save();}
 else await api(`acts/${state.actorId}/versions/0.0`,'PUT',version);
 const build=await api(`acts/${state.actorId}/builds?version=0.0&tag=latest`,'POST');state.buildId=build.id;save();console.log(JSON.stringify({actorId:state.actorId,buildId:build.id,status:build.status}));
}else if(mode==='gateway'){
 if(!state.actorId)throw new Error('Build the private media worker first.');
 const build=await api(`actor-builds/${state.buildId}`);if(build.status!=='SUCCEEDED')throw new Error('Worker build is not ready.');
 const envFile=`${privateDir}/coverlane-upload.env`;
 writeFileSync(envFile,`COVERLANE_UPLOAD_WORKER_TOKEN=${secret}\nCOVERLANE_UPLOAD_ACTOR=${state.actorId}\nCOVERLANE_UPLOAD_APIFY_TOKEN=${token}\nCOVERLANE_UPLOAD_PUSH_ENABLED=${state.pushEnabled === true}\n`,{mode:0o600});
 cli(['secrets','set','--env-file',envFile,'--project-ref',project]);
 for(const name of ['cover-upload','songify','web-player','creator-console','music-analysis'])cli(['functions','deploy',name,'--project-ref',project,'--use-api']);
 console.log(`Upload gateway and catalog integrations deployed. Push ${state.pushEnabled === true ? 'enabled' : 'disabled'}.`);
}else if(mode==='push'){
 const enable=process.argv.includes('--enable'),disable=process.argv.includes('--disable');
 if(enable===disable)throw new Error('Choose exactly one of --enable or --disable.');
 cli(['secrets','set',`COVERLANE_UPLOAD_PUSH_ENABLED=${enable}`,'--project-ref',project]);
 state.pushEnabled=enable;save();console.log(`Cover-ready push ${enable?'enabled':'disabled'}.`);
}else if(mode==='cron'){
 // A new narrow recovery task only wakes paid compute when an upload is due.
 // The existing public-Reel sync schedule is deliberately untouched.
 const sql=`begin; create extension if not exists pg_cron;create extension if not exists pg_net with schema extensions;
 do $$ declare sid uuid; begin
 select id into sid from vault.secrets where name='coverlane_upload_worker_token';
 if sid is null then perform vault.create_secret('${secret}','coverlane_upload_worker_token');else perform vault.update_secret(sid,'${secret}');end if;
 end $$;
 select cron.schedule('coverlane-upload-recovery','* * * * *',$cron$
 select net.http_post(url:='${url}/tick',headers:=jsonb_build_object('Content-Type','application/json','Authorization','Bearer '||(select decrypted_secret from vault.decrypted_secrets where name='coverlane_upload_worker_token')),body:='{}'::jsonb,timeout_milliseconds:=30000);
 $cron$);commit;`;
 database(sql);console.log('Upload recovery/cleanup task active. Instagram schedule unchanged.');
}else if(mode==='status'){
 if(state.buildId){const b=await api(`actor-builds/${state.buildId}`);console.log(JSON.stringify({buildId:b.id,status:b.status,statusMessage:b.statusMessage}));}
 console.log(database("select status,count(*) from cl_cover_uploads group by status; select status,count(*) from cl_cover_push group by status;"));
}else throw new Error('Use database, worker, gateway, push, cron or status.');
