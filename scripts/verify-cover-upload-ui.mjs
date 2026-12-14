import { build } from '../website/node_modules/esbuild/lib/main.js';
import { chromium,expect } from '@playwright/test';
import { createServer } from 'node:http';
import { mkdirSync,writeFileSync } from 'node:fs';
import path from 'node:path';
const root=process.cwd(),out=path.resolve(root,process.env.COVERLANE_UI_EVIDENCE||'.data/cover-uploads-dec8'),platform=process.env.COVERLANE_UI_PLATFORM||'ios';mkdirSync(out,{recursive:true});
const state=path.join(root,'tests/fixtures/cover-upload-state.jsx'), web=path.join(root,'tests/fixtures/profile-services.web.jsx');
const fixture=await build({stdin:{contents:`import React from 'react';import {createRoot} from 'react-dom/client';import Fixture from './tests/fixtures/cover-upload-ui';import {controls} from './tests/fixtures/cover-upload-state';window.uploadTest=controls;const c=document.createElement('canvas');c.width=100;c.height=100;c.getContext('2d').fillRect(0,0,100,100);window.testImage=c.toDataURL('image/png');createRoot(document.getElementById('root')).render(<Fixture/>);`,resolveDir:root,loader:'jsx'},write:false,bundle:true,format:'iife',jsx:'automatic',minify:true,define:{__DEV__:'false','process.env.NODE_ENV':'"production"','process.env.EXPO_OS':'"web"'},mainFields:['browser','module','main'],resolveExtensions:['.web.tsx','.web.ts','.web.jsx','.web.js','.tsx','.ts','.jsx','.js','.json'],plugins:[{name:'upload-fixture',setup(b){
 b.onResolve({filter:/^react-native$/},()=>({path:'rn-wrapper',namespace:'fixture'}));
 b.onLoad({filter:/.*/,namespace:'fixture'},()=>({contents:`export * from '${root}/node_modules/react-native-web/dist/index.js';import {Platform as P,Appearance as A} from '${root}/node_modules/react-native-web/dist/index.js';export const Platform={...P,OS:${JSON.stringify(platform)}};export const Appearance={...A,setColorScheme:()=>{}};`,loader:'js',resolveDir:root}));
 b.onResolve({filter:/^expo-sqlite\/kv-store$/},()=>({path:path.join(root,'tests/fixtures/upload-storage.js')}));
 b.onResolve({filter:/^(expo-router|expo-image-picker|expo-file-system|expo-crypto|expo-notifications)$|(^|\/)lib\/(creator|auth|library|i18n|preferences|player|api)$|^\.\/(auth|creator|library|preferences|i18n|player|api|cover-upload-client|cover-notifications)$/},()=>({path:state}));
 b.onResolve({filter:/^(expo-glass-effect|expo-system-ui|@expo\/vector-icons\/Ionicons)$|^\.\/RemoteImage$/},()=>({path:web}));
 b.onResolve({filter:/components\/SongShareSheet$/},()=>({path:path.join(root,'tests/fixtures/cover-upload-ui.jsx')}));
}}]});
const server=createServer((req,res)=>{res.setHeader('Content-Type',req.url==='/app.js'?'text/javascript':'text/html');res.end(req.url==='/app.js'?fixture.outputFiles[0].contents:'<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>html,body,#root{height:100%;margin:0}#root{display:flex;flex-direction:column}</style><div id="root"></div><script src="/app.js"></script>');});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin=`http://127.0.0.1:${server.address().port}`;
const browser=await chromium.launch({channel:'chrome'}),page=await browser.newPage({viewport:{width:390,height:844}}),errors=[],checks=[];
page.on('pageerror',e=>errors.push(e.message));await page.route('**/*',r=>r.request().url().startsWith(origin)||r.request().url().startsWith('data:')?r.continue():r.abort());
const click=name=>page.getByRole('button',{name,exact:true}).click();
const control=(method,value)=>page.evaluate(({method,value})=>window.uploadTest[method](value),{method,value});
const record=name=>{checks.push(name);console.log('PASS',name);};
try{
 await page.goto(origin);await expect(page.getByRole('button',{name:'Publish cover',exact:true})).toBeDisabled();
 if(platform==='android'){
  await control('setPicked','deferred');await click('Select cover video');await control('setOwner','bob');await control('setOwner','alice');await control('resolvePicker');await expect(page.getByText('Choose your video',{exact:true})).toBeVisible();record('Android discards picker results after a creator account switch');
  await control('route','/creator-studio');await control('pendingDraft',{});await control('route','/upload-cover');await expect(page.getByText('Recovered video.mp4')).toBeVisible();await expect(page.getByRole('textbox',{name:'Song title',exact:true})).toHaveValue('Restored cover');await expect(page.getByRole('textbox',{name:'Original artist',exact:true})).toHaveValue('Restored artist');await control('setPicked','');await click('Choose cover image');await expect(page.getByRole('button',{name:'Publish cover',exact:true})).toBeEnabled();record('Android activity recreation restores the account-scoped draft and pending video');
  await page.reload();await control('route','/creator-studio');await control('pendingDraft',{owner:'bob'});await control('route','/upload-cover');await expect(page.getByText('Choose your video',{exact:true})).toBeVisible();await expect(page.getByRole('textbox',{name:'Song title',exact:true})).toHaveValue('');expect((await page.evaluate(()=>window.uploadTest.inspect())).events.some(e=>e.pendingRead)).toBe(false);record('Android ignores another creator’s saved picker draft');
  await page.evaluate(()=>window.localStorage.clear());await page.reload();
 }
 await control('setPicked','cancel');await click('Select cover video');await expect(page.getByText('Choose your video',{exact:true})).toBeVisible();
 await control('setPicked','long');await click('Select cover video');await expect(page.getByText('Choose a video up to 10 minutes long.',{exact:true})).toBeVisible();
 await control('setPicked','');await click('Select cover video');await click('Choose cover image');await page.getByRole('textbox',{name:'Song title',exact:true}).fill('My new cover');await page.getByRole('textbox',{name:'Original artist',exact:true}).fill('Original Artist');
 await expect(page.getByRole('button',{name:'Publish cover',exact:true})).toBeDisabled();await page.getByRole('checkbox').click();await expect(page.getByRole('button',{name:'Publish cover',exact:true})).toBeEnabled();
 await page.screenshot({path:out+'/upload-form.png',fullPage:true});record('Picker cancellation, duration validation, required metadata/image/permission and themed form');
 await control('setOwner','bob');await expect(page.getByText('Choose your creator account again before uploading.')).toBeVisible();await control('setOwner','alice');
 if(platform==='android')await control('evictPickerCache');
 await click('Publish cover');
 await expect(page.getByText('Upload complete. Your cover is queued for processing.')).toBeVisible();
 expect((await page.evaluate(()=>window.uploadTest.inspect())).events.filter(e=>e.api==='create').length).toBe(1);record('Creator switch isolation and one publication request through real upload provider');
 if(platform==='android'){
  const events=(await page.evaluate(()=>window.uploadTest.inspect())).events;
  expect(events.filter(e=>e.savedPickerFile).length).toBeGreaterThanOrEqual(2);expect(events.filter(e=>e.removedPickerFile).length).toBeGreaterThanOrEqual(2);
  record('Android draft files survive picker-cache eviction and are released after staging');
 }
 await control('fail');await click('Refresh status');await expect(page.getByRole('button',{name:'Retry processing'})).toBeVisible();await click('Retry processing');await expect(page.getByText('Upload complete. Your cover is queued for processing.')).toBeVisible();record('Failed processing can be retried from upload history');
 await control('publish');await click('Refresh status');await expect(page.getByRole('button',{name:'Share to Instagram Story'})).toBeVisible();await page.screenshot({path:out+'/cover-ready.png',fullPage:true});
 await click('Share to Instagram Story');await expect(page.getByText('Ready to share: My new cover')).toBeVisible();expect((await page.evaluate(()=>window.uploadTest.inspect())).events.some(e=>e.fetchArtist==='alice')).toBe(true);record('Published cover opens Story sharing with an initially empty catalog cache');
 expect(errors).toEqual([]);writeFileSync(out+'/verification.json',JSON.stringify({checks,errors},null,2));
}catch(e){console.error(JSON.stringify({errors,body:await page.locator('body').innerText()}));throw e;}finally{await browser.close();server.close();}
