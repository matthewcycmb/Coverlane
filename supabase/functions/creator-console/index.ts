import { creatorConsoleHandler } from './handler.mjs';
const base=Deno.env.get('SUPABASE_URL')!;
const service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
async function call(path:string, options:RequestInit={}) {
  const r=await fetch(`${base}${path}`,{...options,headers:{apikey:service,Authorization:`Bearer ${service}`,'Content-Type':'application/json',...options.headers},signal:AbortSignal.timeout(12000)});
  if(!r.ok) {
    const e=await r.json().catch(()=>({}));
    if(e.code==='42501')throw Object.assign(new Error(e.message),{status:403});
    if(e.code==='22023')throw Object.assign(new Error(e.message),{status:400});
    throw new Error('Creator service request failed');
  }
  return r.json();
}
const rpc=(name:string,args:unknown)=>call(`/rest/v1/rpc/${name}`,{method:'POST',body:JSON.stringify(args)});
Deno.serve(creatorConsoleHandler({
  userForToken:async(token:string)=>{
    const r=await fetch(`${base}/auth/v1/user`,{headers:{apikey:service,Authorization:`Bearer ${token}`},signal:AbortSignal.timeout(8000)});
    return r.ok?r.json():null;
  },
  access:(caller:string,operation:string,target:string|null=null,input:unknown={})=>rpc('cl_web_creator_access',{caller,operation,target,input}),
  limit:(key:string,seconds:number,max:number)=>rpc('sf_api',{action:'limit',payload:{key,seconds,max}}),
  storage:{
    async signMany(files:string[],expiresIn:number){
      const urls:Record<string,string>={};
      for(let i=0;i<files.length;i+=500){
        const items=await call('/storage/v1/object/sign/songify-media',{method:'POST',body:JSON.stringify({paths:files.slice(i,i+500),expiresIn})});
        for(const item of items)if(item.path&&item.signedURL&&!item.error)urls[item.path]=`${base}/storage/v1${item.signedURL}`;
      }return urls;
    },
    put:(file:string,bytes:Uint8Array,type:string)=>call(`/storage/v1/object/songify-media/${encodeURIComponent(file)}`,{method:'POST',headers:{'Content-Type':type},body:new Uint8Array(bytes).buffer}),
    remove:(files:string[])=>call('/storage/v1/object/songify-media',{method:'DELETE',body:JSON.stringify({prefixes:files})}),
  },
}));
