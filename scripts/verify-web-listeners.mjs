// Integration verification against explicitly prepared disposable listeners.
// No passwords, bearer tokens or media signing tokens are printed.
import{readFile}from'node:fs/promises';import assert from'node:assert/strict';
const users=JSON.parse(await readFile(new URL('../.data/private/web-player-qa.json',import.meta.url),'utf8'));
const{createRequire}=await import('node:module');const require=createRequire(new URL('../website/package.json',import.meta.url));const{createClient}=require('@supabase/supabase-js');
const config=JSON.parse(await readFile(new URL('../website/auth.config.json',import.meta.url),'utf8'));
const clients=users.map(()=>createClient(config.supabaseUrl,config.supabaseKey,{auth:{persistSession:false,autoRefreshToken:false}}));
for(let i=0;i<2;i++){const r=await clients[i].auth.signInWithPassword(users[i]);if(r.error)throw r.error;}
const[a,b]=clients;let id;
try{
 const p=await a.from('cl_playlists').insert({name:'RLS verification',track_ids:[]}).select().single();assert.equal(p.error,null);id=p.data.id;
 const snapshots=await Promise.all([a.rpc('cl_listener_library'),b.rpc('cl_listener_library')]);for(const s of snapshots)assert.equal(s.error,null);assert.ok(snapshots[0].data.playlists.some(p=>p.id===id));assert.ok(!snapshots[1].data.playlists.some(p=>p.id===id));
 const forbidden=await b.from('cl_playlists').select('*').eq('id',id);assert.deepEqual(forbidden.data,[]);
 const spoof=await b.from('cl_playlists').insert({user_id:users[0].id,name:'Forbidden'});assert.equal(spoof.status,403);
 await b.from('cl_playlists').update({name:'Overwritten'}).eq('id',id);await b.from('cl_playlists').delete().eq('id',id);
 const own=await a.from('cl_playlists').select('name').eq('id',id).single();assert.equal(own.data.name,'RLS verification');
 const rpc=await b.rpc('cl_playlist_track',{playlist:id,track:'artist/track',adding:true});assert.ok(rpc.error);
 const storage=await b.storage.from('coverlane-listeners').upload(users[0].id+'/forbidden.png',new Uint8Array([1,2,3]),{contentType:'image/png'});assert.ok(storage.error);
 const anon=await fetch(config.supabaseUrl+'/rest/v1/cl_playlists?select=*',{headers:{apikey:config.supabaseKey}});assert.equal(anon.status,401);
 const token=(await a.auth.getSession()).data.session.access_token;
 const streamBody=JSON.stringify({username:'_aaibelll__',id:'DaW6eunvmXV'});
 const endpoint=config.supabaseUrl+'/functions/v1/web-player/stream';
 const noAuth=await fetch(endpoint,{method:'POST',headers:{apikey:config.supabaseKey,'Content-Type':'application/json'},body:streamBody});assert.equal(noAuth.status,401);
 const authorized=await fetch(endpoint,{method:'POST',headers:{apikey:config.supabaseKey,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:streamBody});assert.equal(authorized.status,200);
 const media=await authorized.json();const range=await fetch(media.audio,{headers:{Range:'bytes=0-31'}});assert.equal(range.status,206);assert.ok((await range.arrayBuffer()).byteLength===32);
 console.log('PASS: account isolation, spoofed ownership, update/delete isolation, atomic playlist ownership, private photo isolation, anonymous denial, authenticated streaming and audio range requests.');
}finally{if(id)await a.from('cl_playlists').delete().eq('id',id);await Promise.all(clients.map(c=>c.auth.signOut({scope:'local'})))}
