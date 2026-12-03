import { mobileAccountHandler } from './handler.mjs';
const base=Deno.env.get('SUPABASE_URL')!;
const service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
async function rpc(name:string,args:Record<string,unknown>) {
  const r=await fetch(`${base}/rest/v1/rpc/${name}`,{method:'POST',headers:{apikey:service,Authorization:`Bearer ${service}`,'Content-Type':'application/json'},body:JSON.stringify(args),signal:AbortSignal.timeout(10000)});
  if(!r.ok){const e=await r.json().catch(()=>({}));throw new Error(e.message||'Database unavailable');}return r.json();
}
Deno.serve(mobileAccountHandler({
  adminToken:Deno.env.get('SONGIFY_ADMIN_TOKEN'),
  async userForToken(token:string){const r=await fetch(`${base}/auth/v1/user`,{headers:{apikey:service,Authorization:`Bearer ${token}`},signal:AbortSignal.timeout(8000)});return r.ok?r.json():null;},
  rpc:(action:string,payload:Record<string,unknown>)=>rpc('cl_creator_access',{action,payload}),
  limit:(key:string,seconds:number,max:number)=>rpc('sf_api',{action:'limit',actor:null,payload:{key,seconds,max}}),
}));
