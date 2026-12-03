import { createHandler, hash } from '../songify/handler.mjs';
const cors = { 'Access-Control-Allow-Origin':'*', 'Access-Control-Allow-Headers':'authorization, apikey, content-type', 'Access-Control-Allow-Methods':'GET, POST, OPTIONS', 'Cache-Control':'no-store', 'X-Content-Type-Options':'nosniff' };
const fail = (message,status=400) => Object.assign(new Error(message),{status});
export function creatorConsoleHandler({ userForToken, access, storage, limit }) {
  const reply = (data,status=200) => Response.json(data,{status,headers:cors});
  return async req => {
    try {
      if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
      if(!['GET','POST'].includes(req.method))throw fail('Method not allowed.',405);
      const token=req.headers.get('Authorization')?.replace(/^Bearer /,'');
      if(!token || token.length>8192)throw fail('Sign in to continue.',401);
      const user=await userForToken(token);
      if(!user?.id || !user.email_confirmed_at || !user.email)throw fail('Sign in with a verified email to continue.',401);
      if(!await limit(await hash(`creator-console:${user.id}`),60,100))throw fail('Too many requests. Please try again shortly.',429);
      const path=new URL(req.url).pathname.replace(/^\/(?:functions\/v1\/)?creator-console\/?/,'').replace(/\/$/,'');
      if(path==='me' && req.method==='GET')return reply(await access(user.id,'me'));
      if(path==='grants') {
        if(req.method==='GET')return reply({grants:await access(user.id,'grants')});
        const bytes=new Uint8Array(await req.arrayBuffer());
        if(bytes.length>2048)throw fail('Request too large.',413);
        let body;try{body=JSON.parse(new TextDecoder().decode(bytes));}catch{throw fail('Send a JSON object.');}
        if(!body || !['grant','revoke'].includes(body.action) || !/^[a-zA-Z0-9._]{1,30}$/.test(body.username || '') || typeof body.email!=='string')throw fail('Choose a creator and account email.');
        return reply(await access(user.id,body.action,body.username,{email:body.email.trim().toLowerCase()}));
      }
      const match=/^creators\/([a-zA-Z0-9._]{1,30})\/(me|profile|photo|tracks|track-details|playlists)$/.exec(path);
      if(!match || req.method !== (match[2]==='me'?'GET':'POST'))throw fail('Not found.',404);
      const [,username,operation]=match;
      // Resolve authorization again inside EVERY database operation, including the
      // final mutation. Never exchange this JWT for a long-lived creator secret.
      const scoped=(action,actor,payload={})=>{
        if(action==='limit')return Promise.resolve(true); // Per-user limit applied above.
        if(actor!==username)throw fail('Creator mismatch.',403);
        return access(user.id,action,username,payload);
      };
      const p=(await scoped('catalog',username))[0];
      if(!p || p.deleting)throw fail('Creator not found.',404);
      const handler=createHandler({rpc:scoped,storage,adminToken:'',ownerSession:async()=>({username,deleting:false})});
      const response=await handler(new Request(`https://creator.internal/songify/api/creator/${operation}`,{method:req.method,headers:{'Content-Type':'application/json'},...(req.method==='POST'?{body: req.body,duplex:'half'}:{})}));
      const data=await response.json();
      if(!response.ok)return reply(data,response.status);
      const profile=operation==='me'?data.profile:operation==='photo'?null:data;
      const files=profile ? [profile.avatar,profile.banner,profile.playlistCover,...(profile.tracks||[]).map(t=>t.artwork),...(profile.creatorPlaylists||[]).map(p=>p.cover)] : [data.file];
      const safe=[...new Set(files.filter(f=>typeof f==='string' && /^[\w.-]+\.(jpg|png|webp)$/.test(f)))];
      const artwork=await storage.signMany(safe,300);
      return reply({...data,artwork});
    } catch(e) {return reply({error:e.status?e.message:'Creator access is temporarily unavailable.'},e.status||503);}
  };
}
