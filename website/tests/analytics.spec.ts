import { test, expect } from '@playwright/test';
import { build } from 'esbuild';
import { readFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { renderPlayer, webCatalog, headers } from '../lib/player.mjs';
import { mockPreviews, finishGuestPreview } from './preview-fixture';

const creator = { username:'analytics_artist', name:'Analytics artist', avatar:'/assets/coverlane-mark-v2.png', tracks:[{id:'1',title:'Analytics song',duration:65,artwork:'/assets/coverlane-mark-v2.png'}] };
const catalog = {playlists:[creator]};
let sdk: string, harness: string;
test.afterEach(async ({page}) => { await page.unrouteAll({behavior:'wait'}); });
test.beforeAll(async () => {
  const resolveDir = fileURLToPath(new URL('..',import.meta.url));
  // Intercept all ingestion. Override only headless-bot filtering and batching.
  const result = await build({ stdin:{ contents:'import "./src/analytics-entry.ts"; import ph from "posthog-js"; window.__qaPH = ph;',resolveDir},bundle:true,write:false,format:'iife',define:{__COVERLANE_POSTHOG_TOKEN__:JSON.stringify('phc_coverlane_intercepted_test'),__COVERLANE_POSTHOG_HOST__:JSON.stringify('https://us.i.posthog.com')},plugins:[{name:'test-transport',setup(b){b.onLoad({filter:/analytics-entry\.ts$/},async args=>({contents:(await readFile(args.path,'utf8')).replace("persistence: 'memory',","persistence: 'memory', opt_out_useragent_filter: true, request_batching: false,"),loader:'ts'}));}}] });
  sdk = result.outputFiles[0].text;
  const client = await build({stdin:{contents:'import * as a from "./src/analytics"; import "./src/privacy-controls"; window.__qaAnalytics = a; a.analyticsPage(location.href);',resolveDir},bundle:true,write:false,format:'iife',loader:{'.css':'empty'},define:{__COVERLANE_ANALYTICS_ENABLED__:'true'}});
  harness = client.outputFiles[0].text;
});
async function setup(page: any) {
  const events: any[] = [], errors:string[]=[];
  page.on('pageerror',(e:Error)=>errors.push(e.message));
  await page.route('https://coverlane.app/**',async (route:any)=>{
    const u=new URL(route.request().url());
    if(u.pathname==='/analytics.js')return route.fulfill({contentType:'text/javascript',body:sdk});
    if(u.pathname==='/analytics-harness')return route.fulfill({contentType:'text/html',body:'<!doctype html><div id="analytics-privacy-control"></div><script>'+harness+'</script>'});
    if(u.pathname==='/api/catalog')return route.fulfill({json:webCatalog(catalog)});
    if(route.request().isNavigationRequest() && !['/privacy/','/cookies/'].includes(u.pathname)) {
      const responseHeaders:Record<string,string>={};headers({setHeader:(k:string,v:string)=>responseHeaders[k]=v});
      return route.fulfill({headers:responseHeaders,body:await renderPlayer({catalog,pathname:u.pathname,search:u.search})});
    }
    const response=await page.request.get('http://127.0.0.1:4173'+u.pathname);
    return route.fulfill({response});
  });
  await page.route(/https:\/\/(us\.i|us-assets\.i)\.posthog\.com\/.*/,async(route:any)=>{
    const u=new URL(route.request().url());
    if(u.pathname.endsWith('/config'))return route.fulfill({json:{sessionRecording:false,autocapture_opt_out:true,capturePerformance:false,supportedCompression:['gzip-js']}});
    const body=route.request().postDataBuffer();
    if(body && ['/e/','/s/'].includes(u.pathname)) {
      let data:any;
      try {data=JSON.parse(gunzipSync(body).toString());}catch{try{data=JSON.parse(body.toString());}catch{const p=new URLSearchParams(body.toString());data=JSON.parse(Buffer.from(p.get('data')||'','base64').toString());}}
      events.push(...(data.batch || (Array.isArray(data)?data:[data])));
    }
    return route.fulfill({json:{status:1,featureFlags:{}}});
  });
  await mockPreviews(page);
  return {events,errors};
}
test('fresh visits count without consent, a popup, persistent identifiers or recordings',async({page,context})=>{
  const {events,errors}=await setup(page);
  await page.goto('https://coverlane.app/leaderboard');
  await expect.poll(()=>events.filter(e=>e.event==='$pageview').length).toBe(1);
  const props=events.find(e=>e.event==='$pageview').properties;
  expect(props).toMatchObject({page_type:'leaderboard',app:'coverlane_web',environment:'production',measurement_mode:'cookieless',measurement_version:2,$cookieless_mode:true});
  await expect(page.getByRole('region',{name:'Privacy choices'})).toHaveCount(0);
  expect(await page.evaluate(()=>Object.keys(localStorage).filter(k=>/^(ph_|__ph_)/.test(k)))).toEqual([]);
  expect(await page.evaluate(()=>Object.keys(sessionStorage).filter(k=>/^ph_/.test(k)))).toEqual([]);
  expect((await context.cookies()).filter(c=>/^(ph_|__ph_)/.test(c.name))).toEqual([]);
  expect(await page.evaluate(()=>(window as any).__qaPH.sessionRecordingStarted())).toBe(false);
  expect(errors).toEqual([]);
});
test('one pageview and one playback start; private text and auth fields stay out of analytics',async({page})=>{
  const {events,errors}=await setup(page);
  await page.goto('https://coverlane.app/artist/analytics_artist/?view=songs&utm_source=instagram&q=private-search');
  await expect.poll(()=>events.filter(e=>e.event==='$pageview').length).toBe(1);
  await page.getByRole('button',{name:'Play Analytics song',exact:true}).click();
  await expect.poll(()=>events.filter(e=>e.event==='playback_started').length).toBe(1);
  await page.locator('.player-bar').getByRole('button',{name:'Pause',exact:true}).click();
  await page.locator('.player-bar').getByRole('button',{name:'Play',exact:true}).click();
  await finishGuestPreview(page);
  await expect.poll(()=>events.filter(e=>e.event==='preview_completed').length).toBe(1);
  expect(events.filter(e=>e.event==='playback_started')).toHaveLength(1);
  expect(events[0].properties.$current_url).toBe('https://coverlane.app/artist/analytics_artist/?view=songs');
  await page.getByRole('dialog').getByRole('button',{name:'Sign up for free'}).click();
  await expect(page.locator('.auth-page')).toBeVisible();
  await page.locator('input[type=email]').fill('private-test@example.test');
  await page.locator('input[type=password]').fill('private-test-password');
  expect(JSON.stringify(events)).not.toContain('private-test');
  expect(JSON.stringify(events)).not.toContain('private-search');
  expect(events.some(e=>e.event==='$snapshot')).toBe(false);
  expect(errors).toEqual([]);
});
test('real SPA navigation and reload each add exactly one view',async({page})=>{
  const {events}=await setup(page);
  await page.goto('https://coverlane.app/leaderboard');
  await expect.poll(()=>events.filter(e=>e.event==='$pageview').length).toBe(1);
  await page.evaluate(()=>{history.pushState(null,'','/artist/analytics_artist/');dispatchEvent(new PopStateEvent('popstate'));});
  await expect.poll(()=>events.filter(e=>e.event==='$pageview').length).toBe(2);
  await page.goBack();
  await expect.poll(()=>events.filter(e=>e.event==='$pageview').length).toBe(3);
  await page.reload();
  await expect.poll(()=>events.filter(e=>e.event==='$pageview').length).toBe(4);
});
test('route deduplication preserves private destinations, ignores tracking-only changes and counts bfcache returns',async({page})=>{
  const {events}=await setup(page);
  await page.goto('https://coverlane.app/analytics-harness');
  await expect.poll(()=>events.filter(e=>e.event==='$pageview').length).toBe(1);
  await page.evaluate(()=>{
    const a=(window as any).__qaAnalytics;
    a.analyticsPage('/playlist/private-one/?token=secret-one');
    a.analyticsPage('/playlist/private-one/?token=secret-two&utm_source=instagram');
    a.analyticsPage('/playlist/private-two/');
  });
  await expect.poll(()=>events.filter(e=>e.event==='$pageview').length).toBe(3);
  expect(events.filter(e=>e.event==='$pageview').slice(1).map(e=>e.properties.$pathname)).toEqual(['/playlist/private/','/playlist/private/']);
  expect(JSON.stringify(events)).not.toMatch(/private-one|private-two|secret-one|secret-two/);
  await page.evaluate(()=>dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true})));
  await expect.poll(()=>events.filter(e=>e.event==='$pageview').length).toBe(4);
});
test('privacy controls never duplicate an already counted page and withdrawal blocks the SDK',async({page})=>{
  const {events}=await setup(page);
  await page.goto('https://coverlane.app/analytics-harness');
  await expect.poll(()=>events.filter(e=>e.event==='$pageview').length).toBe(1);
  await page.getByRole('button',{name:'Save privacy preferences'}).click();
  await page.getByLabel('Count cookieless visits').uncheck();
  await page.getByRole('button',{name:'Save privacy preferences'}).click();
  const count=events.length;
  await page.evaluate(()=>(window as any).__qaPH.capture('must_not_send',{}, {send_instantly:true}));
  expect(events).toHaveLength(count);
  await page.getByLabel('Count cookieless visits').check();
  await page.getByRole('button',{name:'Save privacy preferences'}).click();
  await page.evaluate(()=>(window as any).__qaPH.capture('allowed_again',{}, {send_instantly:true}));
  await expect.poll(()=>events.some(e=>e.event==='allowed_again')).toBe(true);
  expect(events.filter(e=>e.event==='$pageview')).toHaveLength(1);
});
test('legacy identifiers are cleared, sign-in is preserved and account IDs are never captured',async({page,context})=>{
  await page.addInitScript(()=>{
    localStorage.setItem('ph_old_posthog','legacy-id');
    sessionStorage.setItem('ph_old_session','legacy-session');
    localStorage.setItem('sb-fixture-auth-token','keep-session');
    localStorage.setItem('coverlane-auth-analytics','old-attempt');
  });
  await context.addCookies([{name:'ph_old_cookie',value:'legacy-id',domain:'.coverlane.app',path:'/'}]);
  const {events}=await setup(page);
  await page.goto('https://coverlane.app/analytics-harness');
  await expect.poll(()=>events.filter(e=>e.event==='$pageview').length).toBe(1);
  await page.evaluate(()=>{
    const a=(window as any).__qaAnalytics;
    a.analyticsIdentity('private-account-id');
    a.analyticsAuthStarted('login','google');
    a.analyticsAuthCompleted();a.analyticsAuthCompleted();
    (window as any).__qaPH.identify('private-account-id');
  });
  await expect.poll(()=>events.filter(e=>e.event==='authentication_completed').length).toBe(1);
  expect(JSON.stringify(events)).not.toContain('private-account-id');
  expect(events.some(e=>e.event==='$identify'||e.event==='$snapshot')).toBe(false);
  expect(await page.evaluate(()=>localStorage.getItem('sb-fixture-auth-token'))).toBe('keep-session');
  expect(await page.evaluate(()=>Object.keys(localStorage).filter(k=>/^ph_|coverlane-auth-analytics/.test(k)))).toEqual([]);
  expect((await context.cookies()).filter(c=>/^ph_/.test(c.name))).toEqual([]);
});
for(const state of ['saved opt-out','old refusal','globalPrivacyControl','doNotTrack'])test(state+' remains respected',async({page})=>{
  const {events}=await setup(page);
  await page.addInitScript(state=>{
    if(state==='saved opt-out')localStorage.setItem('coverlane-analytics-opt-out','1');
    else if(state==='old refusal')localStorage.setItem('coverlane-privacy-choice',JSON.stringify({version:1,analytics:false,recordings:false,savedAt:Date.now()}));
    else Object.defineProperty(navigator,state,{value:state==='doNotTrack'?'1':true});
  },state);
  let loaded=false;page.on('request',r=>{if(r.url().endsWith('/analytics.js'))loaded=true;});
  await page.goto('https://coverlane.app/artist/analytics_artist/?view=songs');
  await page.getByRole('button',{name:'Play Analytics song',exact:true}).click();
  await expect.poll(()=>page.evaluate(()=>(window as any).__previewAudio[0].currentTime)).toBeGreaterThan(0);
  expect(loaded).toBe(false);expect(events).toEqual([]);
});
test('blocked browser storage does not prevent cookieless pageviews',async({page})=>{
  const {events,errors}=await setup(page);
  await page.addInitScript(()=>{
    for(const key of ['localStorage','sessionStorage'])Object.defineProperty(window,key,{get(){throw new DOMException('Disabled','SecurityError');}});
  });
  await page.goto('https://coverlane.app/leaderboard');
  await expect.poll(()=>events.filter(e=>e.event==='$pageview').length).toBe(1);
  expect(errors).toEqual([]);
});
test('the privacy link opens a permanent page control, with no consent overlay',async({page})=>{
  const {events}=await setup(page);
  await page.goto('https://coverlane.app/leaderboard');
  await expect.poll(()=>events.filter(e=>e.event==='$pageview').length).toBe(1);
  await page.getByRole('button',{name:'Privacy choices',exact:true}).first().click();
  await expect(page).toHaveURL('https://coverlane.app/privacy/#analytics');
  await expect(page.getByLabel('Count cookieless visits')).toBeChecked();
  await page.getByLabel('Count cookieless visits').uncheck();
  await page.getByRole('button',{name:'Save privacy preferences'}).click();
  await page.reload();
  await expect(page.getByLabel('Count cookieless visits')).not.toBeChecked();
  expect(await page.evaluate(()=>(window as any).__qaPH)).toBeUndefined();
});
test('a landing counts even when the browser never supplies an animation frame',async({page})=>{
  const {events}=await setup(page);
  await page.addInitScript(()=>{window.requestAnimationFrame=()=>0;});
  await page.goto('https://coverlane.app/analytics-harness');
  await expect.poll(()=>events.filter(e=>e.event==='$pageview').length).toBe(1);
});
test('blocking analytics does not block audio playback',async({page})=>{
  await setup(page);await page.route('**/analytics.js',route=>route.abort());
  await page.goto('https://coverlane.app/artist/analytics_artist/?view=songs');
  await page.getByRole('button',{name:'Play Analytics song',exact:true}).click();
  await expect.poll(()=>page.evaluate(()=>(window as any).__previewAudio[0].currentTime)).toBeGreaterThan(0);
  await expect(page.getByRole('dialog')).toHaveCount(0);
});
