import { useSyncExternalStore } from 'react';
const listeners=new Set(); const state={route:'/upload-cover',owner:'alice',jobs:[],saved:[],picked:'',events:[],permission:true,user:'c0080000-1111-4111-8111-000000000001'};
let revision=0;
let finishPicker;
const emit=()=>{revision++;listeners.forEach(fn=>fn());};
export const useFixture=()=>{useSyncExternalStore(fn=>{listeners.add(fn);return()=>listeners.delete(fn);},()=>revision);return state;};
export const controls={inspect:()=>state,setOwner:owner=>{state.owner=owner;emit();},setPicked:picked=>{state.picked=picked;},route:route=>{state.route=route;emit();},publish:()=>{state.jobs.forEach(j=>{j.status='published';j.published_at=new Date().toISOString();});emit();},fail:()=>{state.jobs.forEach(j=>{j.status='failed';j.error='Could not process video';});emit();}};
controls.resolvePicker=()=>finishPicker?.({canceled:false,assets:[{uri:window.testImage,fileName:'Late video.mp4',mimeType:'video/mp4',duration:30000}]});
controls.pendingDraft=({owner='alice',userId=state.user,at=Date.now()}={})=>{
 window.localStorage.setItem(`coverlane.upload-picker.${state.user}.alice`,JSON.stringify({userId,owner,kind:'video',title:'Restored cover',artist:'Restored artist',rights:true,video:null,image:null,at}));
 state.pending={canceled:false,assets:[{uri:window.testImage,fileName:'Recovered video.mp4',mimeType:'video/mp4',duration:30000}]};
};
export const router={push:value=>{state.route=typeof value==='string'?value:value.pathname;state.params=value.params||{};state.events.push({route:value});emit();},replace:value=>router.push(value),back:()=>router.push('/creator-studio'),canGoBack:()=>true};
export const usePathname=()=>useFixture().route;
export const useLocalSearchParams=()=>useFixture().params||{};
const profile={username:'alice',name:'Alice Artist',tracks:[]};
const refresh=async()=>{};
export function useCreator(){const s=useFixture();return {account:s.owner?{username:s.owner,profile:{...profile,username:s.owner}}:null,refresh};}
export function useAuth(){const s=useFixture();return {user:{id:s.user},progress:{completed_at:'now'}};}
export function useLibrary(){return {library:{playlists:[]},refresh};}
export function usePlayer(){return {};}
export function usePreferences(){return {preferences:{appearance:'dark'}};}
export function useI18n(){return {t:s=>s,errorText:e=>String(e?.message||e),locale:'en'};}
export const VideoExportPreset={Passthrough:0};
export async function launchImageLibraryAsync(options){if(state.picked==='deferred')return new Promise(resolve=>{finishPicker=resolve;});if(state.picked==='cancel')return {canceled:true};return {canceled:false,assets:[{uri:window.testImage,fileName:options.mediaTypes[0]==='videos'?'Cover.mov':'Cover.jpg',mimeType:options.mediaTypes[0]==='videos'?'video/quicktime':'image/jpeg',duration:state.picked==='long'?601000:30000}]};}
export async function getPendingResultAsync(){state.events.push({pendingRead:true});const result=state.pending;state.pending=null;return result;}
const savedFiles = new Map();
controls.evictPickerCache=()=>{state.pickerCacheEvicted=true;};
const fileURI = parts => parts.map(part => typeof part === 'string' ? part : part.uri).join('/').replace(/([^:])\/{2,}/g, '$1/');
export class File {
 constructor(...parts){this.uri=fileURI(parts);this.size=state.picked==='large'?300*1024*1024:1024;this.name=this.uri.split('/').pop();}
 get exists(){return savedFiles.has(this.uri);}
 async copy(destination){savedFiles.set(destination.uri,this.size);state.events.push({savedPickerFile:true});}
 delete(){savedFiles.delete(this.uri);state.events.push({removedPickerFile:true});}
}
export class Directory {
 constructor(...parts){this.uri=fileURI(parts);this.exists=true;}
 create(){}
 list(){return [...savedFiles.keys()].filter(uri=>uri.startsWith(this.uri+'/')).map(uri=>new File(uri));}
}
export const Paths={document:{uri:'file:///test/'}};
export const randomUUID=()=> 'c0080000-2222-4222-8222-000000000001';
export const uploadTrackId=id=>'upload-'+id.replaceAll('-','');
export async function readLocalUploads(){return state.saved;}
export async function saveLocalUploads(uid,rows){state.saved=[...rows];}
export async function stageUploadFile(file){
 if(state.pickerCacheEvicted&&!savedFiles.has(file.uri))throw new Error('Android evicted the picker cache.');
 return {...file,uri:'file:///staged/'+file.name};
}
export async function removeUploadFiles(){}
export async function transferCover(uid,entry,save,progress){progress(.5);await new Promise(r=>setTimeout(r,200));progress(1);await coverUploadRequest(uid,'complete',{id:entry.id});}
export async function coverUploadRequest(uid,route,body){state.events.push({api:route,body});if(route==='list')return state.jobs.map(j=>({...j}));if(route==='create'){const j={id:body.id,user_id:uid,username:body.username,title:body.title,original_artist:body.originalArtist,status:'uploading',created_at:new Date().toISOString(),seen_at:null};state.jobs.push(j);return {...j};}const job=state.jobs.find(j=>j.id===body?.id);if(route==='complete'||route==='retry'){job.status='queued';job.error=null;}if(route==='seen')job.seen_at=new Date().toISOString();if(route==='cancel')job.status='cancelled';return true;}
export const registerCoverNotifications=async()=>state.permission;
export const setCoverNotificationUser=()=>{};
export const observeCoverNotificationToken=()=>({remove:()=>{}});
const sub=()=>({remove:()=>{}});
export const getLastNotificationResponseAsync=async()=>null;
export const clearLastNotificationResponseAsync=async()=>{};
export const addNotificationResponseReceivedListener=sub,addNotificationReceivedListener=sub,addPushTokenListener=sub;
export const api={playlist:async username=>{state.events.push({fetchArtist:username});return {username,name:'Alice Artist',tracks:[{id:uploadTrackId('c0080000-2222-4222-8222-000000000001'),title:'My new cover'}]};}};
