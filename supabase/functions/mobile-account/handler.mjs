const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Cache-Control': 'no-store' };
export const digest = async value => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)))].map(b=>b.toString(16).padStart(2,'0')).join('');
const randomToken = () => [...crypto.getRandomValues(new Uint8Array(32))].map(b=>b.toString(16).padStart(2,'0')).join('');
export function randomPin() {
  // Rejection sampling avoids modulo bias.
  let n; do { n=crypto.getRandomValues(new Uint32Array(1))[0]; } while(n>=4294960000);
  return String(n%10000).padStart(4,'0');
}
export function mobileAccountHandler({ adminToken, userForToken, rpc, limit }) {
  const reply=(data,status=200)=>Response.json(data,{status,headers});
  return async req=>{
    try {
      if(req.method==='OPTIONS') return new Response(null,{status:204,headers});
      if(req.method!=='POST') return reply({error:'Method not allowed'},405);
      if(Number(req.headers.get('content-length'))>4096) return reply({error:'Request too large'},413);
      const raw=await req.text();if(raw.length>4096)return reply({error:'Request too large'},413);
      let body;try{body=JSON.parse(raw)}catch{return reply({error:'Send a JSON object'},400)}
      if(!body||typeof body!=='object'||Array.isArray(body))return reply({error:'Send a JSON object'},400);
      const route=new URL(req.url).pathname.split('/').pop();
      const token=req.headers.get('authorization')?.replace(/^Bearer /,'')||'';
      if(route==='issue'||route==='revoke') {
        if(!adminToken||!token||await digest(token)!==await digest(adminToken))return reply({error:'Developer access required'},403);
        if(!/^[a-zA-Z0-9._]{1,30}$/.test(body.username||''))return reply({error:'Invalid creator'},400);
        if(route==='revoke')return reply(await rpc('revoke',{username:body.username}));
        const email=String(body.email||'').trim().toLowerCase();
        if(email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return reply({error:'Provide the recipient’s account email'},400);
        const code=randomPin(),recipientHash=await digest(`${adminToken}:recipient:${email}`),codeHash=await digest(`${adminToken}:pin:${email}:${code}`);
        const result=await rpc('issue',{username:body.username,recipientHash,codeHash});
        return reply({...result,code,username:body.username});
      }
      if(!['claim','session'].includes(route))return reply({error:'Not found'},404);
      const user=token?await userForToken(token):null;
      if(!user?.id||!user.email||!user.email_confirmed_at)return reply({error:'Sign in with your verified Coverlane account first.'},401);
      if(route==='claim') {
        const ip=(req.headers.get('x-forwarded-for')||'unknown').split(',').at(-1).trim().slice(0,128);
        const limits=await Promise.all([
          limit(await digest(`${adminToken}:claim:user:${user.id}`),900,5),
          limit(await digest(`${adminToken}:claim:ip:${ip}`),3600,30),
        ]);
        if(limits.some(x=>!x))return reply({error:'Too many attempts. Wait 15 minutes before trying again.'},429);
        if(!/^\d{4}$/.test(body.code||''))return reply({error:'Enter your four-digit code.'},400);
        const email=user.email.trim().toLowerCase();
        const result=await rpc('claim',{userId:user.id,recipientHash:await digest(`${adminToken}:recipient:${email}`),codeHash:await digest(`${adminToken}:pin:${email}:${body.code}`)});
        if(!result)return reply({error:'This code is invalid, expired, already used, or assigned to a different email.'},400);
      } else if(!await limit(await digest(`${adminToken}:session:${user.id}`),60,20))return reply({error:'Please wait a moment and try again.'},429);
      const creatorToken=randomToken();
      const session=await rpc('session',{userId:user.id,sessionHash:await digest(creatorToken)});
      return reply(session?{...session,token:creatorToken}:null);
    }catch(error){
      // Never return database diagnostics, credentials or recipient identities.
      const message=String(error?.message||'');
      if(message.includes('Revoke existing'))return reply({error:'Revoke existing creator access before issuing a new code.'},409);
      if(message.includes('Creator not found'))return reply({error:'Creator not found.'},404);
      return reply({error:'Coverlane could not complete this request. Please try again.'},503);
    }
  };
}
