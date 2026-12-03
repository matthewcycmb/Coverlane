import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
const version='20261203090000';
const args=[readFileSync('supabase/.temp/pooler-url','utf8').trim(),'-X','-q','-v','ON_ERROR_STOP=1'];
const options={encoding:'utf8',timeout:60000,env:{...process.env,PGPASSWORD:readFileSync('.data/private/songify-supabase-database-password','utf8').trim(),PGSSLMODE:'require',PGCONNECT_TIMEOUT:'10'}};
const existing=spawnSync('psql',[...args,'-tA','-c',`select exists(select 1 from supabase_migrations.schema_migrations where version='${version}')`],options);
if(existing.status)throw Error(existing.stderr||'Migration lookup failed');
if(existing.stdout.trim()==='t')console.log('Monthly-listener migration is already installed.');
else {
  const sql=readFileSync(`supabase/migrations/${version}_live_monthly_listeners.sql`,'utf8');
  const result=spawnSync('psql',args,{...options,input:`BEGIN; SET LOCAL statement_timeout='30s'; SET LOCAL lock_timeout='10s';\n${sql}\nINSERT INTO supabase_migrations.schema_migrations(version) VALUES('${version}'); COMMIT;`});
  if(result.status)throw Error(result.stderr||'Migration failed');
  console.log('Monthly-listener migration installed; existing listener records preserved.');
}
