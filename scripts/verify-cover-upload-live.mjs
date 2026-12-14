// Exercises the production transport with a synthetic, private QA profile.
// Never uses real creator recordings. Every account/object/profile is cleaned up.
import { readFileSync,writeFileSync,mkdirSync } from 'node:fs';
import { mkdtemp,rm,readFile } from 'node:fs/promises';
import { randomUUID,randomBytes } from 'node:crypto';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { run } from '../server/media.mjs';
import { resumableUpload } from '../src/lib/resumable-upload.ts';
const base='https://ouofneypzbgrshoeaofx.supabase.co';
const keys=JSON.parse(readFileSync('.data/private/songify-supabase-keys.json','utf8'));
const service=keys.find(k=>k.name==='service_role').api_key;
const anon=JSON.parse(readFileSync('src/lib/auth-config.json','utf8')).supabaseKey;
const id=randomUUID(),username=`qa_upload_${id.replaceAll('-','').slice(0,12)}`;
const dir=await mkdtemp(path.join(tmpdir(),'cover-upload-live-'));
const log=[],started=Date.now();let userId,access,created=false;
async function request(route,method='GET',body,token=service){
 const r=await fetch(base+route,{method,headers:{apikey:token===service?service:anon,Authorization:`Bearer ${token}`,'Content-Type':'application/json',Prefer:'return=representation'},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(30000)});
 const text=await r.text();const data=text?JSON.parse(text):null;
 if(!r.ok)throw new Error(`${method} ${route.split('?')[0]} failed (${r.status}): ${data?.error||data?.message||'request rejected'}`);
 return data;
}
const user=(route,body)=>request('/functions/v1/cover-upload/'+route,body===undefined?'GET':'POST',body,access);
try{
 await run('ffmpeg',['-v','error','-y','-f','lavfi','-i','color=c=blue:s=160x240:d=2','-f','lavfi','-i','sine=frequency=440:duration=2','-c:v','libx264','-pix_fmt','yuv420p','-c:a','aac','-shortest',path.join(dir,'video.mp4')]);
 await run('ffmpeg',['-v','error','-y','-f','lavfi','-i','color=c=red:s=100x100','-frames:v','1',path.join(dir,'cover.jpg')]);
 const video=await readFile(path.join(dir,'video.mp4')),image=await readFile(path.join(dir,'cover.jpg'));
 const password=randomBytes(30).toString('base64url'),email=`${username}@example.invalid`;
 const account=await request('/auth/v1/admin/users','POST',{email,password,email_confirm:true});userId=account.id;
 await request('/rest/v1/sf_creators','POST',{username,data:{username,name:'Private upload QA',reviewOnly:true,tracks:[]}});created=true;
 await request('/rest/v1/cl_creator_grants','POST',{username,email,user_id:userId,claimed_at:new Date().toISOString()});
 const login=await request('/auth/v1/token?grant_type=password','POST',{email,password},anon);access=login.access_token;
 const capabilities=await user('capabilities');if(!capabilities.uploads||capabilities.push)throw new Error('Unexpected upload/push activation flags');
 await user('create',{id,username,title:'Synthetic upload verification',originalArtist:'Coverlane QA',videoBytes:video.length,imageBytes:image.length,videoType:'video/mp4',imageType:'image/jpeg',rightsConfirmed:true});
 for(const [kind,data,type]of[['video',video,'video/mp4'],['image',image,'image/jpeg']]){
  await resumableUpload({endpoint:base.replace('.supabase.co','.storage.supabase.co')+'/storage/v1/upload/resumable',path:`${userId}/${id}/${kind}`,type,size:data.length,signal:AbortSignal.timeout(90000),headers:async()=>({apikey:anon,Authorization:`Bearer ${access}`}),read:async(offset,length)=>new Uint8Array(data.subarray(offset,offset+length)),remember:async()=>{},progress:()=>{}});
 }
 log.push('Authenticated TUS uploads passed with real private-storage policies.');
 await user('complete',{id});await user('complete',{id});
 let job;
 for(let attempt=0;attempt<84;attempt++){
  job=(await user('list')).find(j=>j.id===id);
  if(job?.status==='published')break;
  if(job?.status==='failed')throw new Error(job.error||'Live processing failed');
  if(attempt%6===0)console.log(JSON.stringify({status:job?.status,seconds:Math.round((Date.now()-started)/1000)}));
  await new Promise(r=>setTimeout(r,5000));
 }
 if(job?.status!=='published')throw new Error('Upload did not publish within seven minutes.');
 const records=await request(`/rest/v1/sf_creators?username=eq.${username}&select=data`);
 const tracks=records[0].data.tracks;if(tracks.length!==1||tracks[0].uploadId!==id||tracks[0].originalArtist!=='Coverlane QA')throw new Error('Published track metadata/uniqueness mismatch');
 for(const asset of [tracks[0].audio,tracks[0].video,tracks[0].artwork]){
  const r=await fetch(`${base}/storage/v1/object/authenticated/songify-media/${asset}`,{method:'HEAD',headers:{apikey:service,Authorization:`Bearer ${service}`}});if(!r.ok||Number(r.headers.get('content-length'))<=0)throw new Error('Processed media missing');
 }
 log.push('Cloud FFmpeg worker published exactly one cover with all three playable assets.');
 await user('seen',{id});if(!(await user('list')).find(j=>j.id===id)?.seen_at)throw new Error('Ready notice acknowledgement not saved');
 log.push('Ready history and notice acknowledgement passed; push activation remains disabled.');
 mkdirSync('.data/cover-uploads-dec8',{recursive:true});writeFileSync('.data/cover-uploads-dec8/live-verification.json',JSON.stringify({checks:log,processingSeconds:Math.round((Date.now()-started)/1000),testedAt:new Date().toISOString()},null,2));
 for(const message of log)console.log('PASS '+message);
}finally{
 const errors=[];
 if(userId){try{await request('/storage/v1/object/coverlane-uploads','DELETE',{prefixes:[`${userId}/${id}/video`,`${userId}/${id}/image`]});}catch(e){errors.push(e.message);}}
 const stem=`${username}-upload-${id.replaceAll('-','')}`;
 try{await request('/storage/v1/object/songify-media','DELETE',{prefixes:['m4a','mp4','jpg'].map(s=>`${stem}.${s}`)});}catch(e){errors.push(e.message);}
 if(created){try{await request(`/rest/v1/sf_creators?username=eq.${username}`,'DELETE');}catch(e){errors.push(e.message);}}
 if(userId){try{await request(`/auth/v1/admin/users/${userId}`,'DELETE');}catch(e){errors.push(e.message);}}
 await rm(dir,{recursive:true,force:true});
 if(errors.length)throw new Error('QA cleanup needs attention: '+errors.join('; '));
 console.log('Removed the synthetic QA account, profile and media.');
}
