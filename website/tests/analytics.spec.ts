import { test, expect } from '@playwright/test';
import { build } from 'esbuild';
import { readFile } from 'node:fs/promises';
import { gunzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { renderPlayer, webCatalog, headers } from '../lib/player.mjs';
import { mockPreviews, finishGuestPreview } from './preview-fixture';

const creator = { username:'analytics_artist', name:'Analytics artist', avatar:'/assets/coverlane-mark.png', tracks:[{id:'1',title:'Analytics song',duration:65,artwork:'/assets/coverlane-mark.png'}] };
const catalog = {playlists:[creator]};
let sdk: string;
test.beforeAll(async () => {
  // Test-only bot-filter override. Production keeps bot filtering enabled.
  const result = await build({ stdin:{ contents:'import "./src/analytics-entry.ts"; import ph from "posthog-js"; window.__qaPH = ph;',resolveDir:fileURLToPath(new URL('..',import.meta.url))},bundle:true,write:false,format:'iife',define:{__COVERLANE_POSTHOG_TOKEN__:JSON.stringify('phc_coverlane_intercepted_test'),__COVERLANE_POSTHOG_HOST__:JSON.stringify('https://us.i.posthog.com')},plugins:[{name:'test-bot-filter',setup(b){b.onLoad({filter:/analytics-entry\.ts$/},async args=>({contents:(await readFile(args.path,'utf8')).replace('persistence: "localStorage",','persistence: "localStorage", opt_out_useragent_filter: true, request_batching: false,'),loader:'ts'}));}}] });
  sdk = result.outputFiles[0].text;
});
async function setup(page: any, data = catalog) {
  const events: any[] = [], errors:string[]=[];
  page.on('pageerror',(e:Error)=>errors.push(e.message));
  await page.route('https://coverlane.app/**',async (route:any)=>{
    const u=new URL(route.request().url());
    if(u.pathname==='/analytics.js')return route.fulfill({contentType:'text/javascript',body:sdk});
    if(u.pathname==='/api/catalog')return route.fulfill({json:webCatalog(data)});
    if(route.request().isNavigationRequest()) {
      const responseHeaders:Record<string,string>={};headers({setHeader:(k:string,v:string)=>responseHeaders[k]=v});
      return route.fulfill({headers:responseHeaders,body:await renderPlayer({catalog:data,pathname:u.pathname,search:u.search})});
    }
    const response=await page.request.get('http://127.0.0.1:4173'+u.pathname);
    return route.fulfill({response});
  });
  await page.route(/https:\/\/(us\.i|us-assets\.i)\.posthog\.com\/.*/,async(route:any)=>{
    const u=new URL(route.request().url());
    if(u.pathname.includes('posthog-recorder'))return route.continue();
    if(u.pathname.endsWith('/config'))return route.fulfill({json:{sessionRecording:{endpoint:'/s/',recorderVersion:'v2',scriptConfig:{script:'posthog-recorder'},consoleLogRecordingEnabled:false,recordCanvas:false},autocapture_opt_out:true,capturePerformance:false,supportedCompression:['gzip-js']}});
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
test('leaderboard pageviews and recordings use the public route and stop at login',async({page})=>{
  const {events,errors}=await setup(page);
  await page.goto('https://coverlane.app/leaderboard');
  await expect.poll(()=>events.filter(e=>e.event==='$pageview').length).toBe(1);
  expect(events.find(e=>e.event==='$pageview').properties.page_type).toBe('leaderboard');
  await expect.poll(()=>page.evaluate(()=>(window as any).__qaPH?.sessionRecordingStarted())).toBe(true);
  await page.locator('.account-nav').getByRole('button',{name:'Log in',exact:true}).click();
  await expect(page.locator('.auth-page')).toBeVisible();
  await expect.poll(()=>page.evaluate(()=>(window as any).__qaPH.sessionRecordingStarted())).toBe(false);
  expect(errors).toEqual([]);
});
test('real SDK tracks one pageview and one audio start; masks URLs, inputs, and private routes',async({page})=>{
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
  expect(events.find(e=>e.event==='$pageview').properties.$current_url).toBe('https://coverlane.app/artist/analytics_artist/?view=songs');
  await expect.poll(()=>page.evaluate(()=>(window as any).__qaPH?.sessionRecordingStarted())).toBe(true);
  const recordingConfig=await page.evaluate(()=>{
    const c=(window as any).__qaPH.config;
    return {mask:c.session_recording.maskAllInputs,console:c.enable_recording_console_log,performance:c.capture_performance,url:c.session_recording.maskCapturedNetworkRequestFn({name:location.href+'#access_token=private'}).name};
  });
  await expect.poll(()=>events.some(e=>e.event==='$snapshot'), {timeout:15000}).toBe(true);
  expect(recordingConfig).toEqual({mask:true,console:false,performance:false,url:'https://coverlane.app/artist/analytics_artist/?view=songs'});
  await page.getByRole('dialog').getByRole('button',{name:'Sign up for free'}).click();
  await expect(page.locator('.auth-page')).toBeVisible();
  expect(await page.evaluate(()=>(window as any).__qaPH.sessionRecordingStarted())).toBe(false);
  await page.locator('input[type=email]').fill('private-test@example.test');
  await page.locator('input[type=password]').fill('private-test-password');
  expect(JSON.stringify(events)).not.toContain('private-test');
  expect(JSON.stringify(events)).not.toContain('private-search');
  expect(errors).toEqual([]);
});
test('opt-out prevents loading the SDK',async({page})=>{
  let loaded=false;await setup(page);await page.addInitScript(()=>localStorage.setItem('coverlane-analytics-opt-out','1'));
  page.on('request',r=>{if(r.url().endsWith('/analytics.js'))loaded=true;});
  await page.goto('https://coverlane.app/');await expect(page.locator('#web-player')).not.toBeEmpty();
  expect(loaded).toBe(false);
});
test('blocking analytics does not block audio playback',async({page})=>{
  await setup(page);await page.route('**/analytics.js',route=>route.abort());
  await page.goto('https://coverlane.app/artist/analytics_artist/?view=songs');
  await page.getByRole('button',{name:'Play Analytics song',exact:true}).click();
  await expect.poll(()=>page.evaluate(()=>(window as any).__previewAudio[0].currentTime)).toBeGreaterThan(0);
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('replay artwork still loads after the original signed image expires', async ({page, context}) => {
  const origin = 'https://ouofneypzbgrshoeaofx.supabase.co';
  const stable = origin + '/functions/v1/songify/media/replay-cover.jpg';
  const signed = origin + '/storage/v1/object/sign/songify-media/replay-cover.jpg?token=expiring-replay-image';
  const art = await readFile(fileURLToPath(new URL('../assets/coverlane-mark.png', import.meta.url)));
  let expired = false;
  await context.route(signed, route => route.fulfill({status: expired ? 400 : 200, contentType: 'image/png', body: expired ? Buffer.from('expired') : art}));
  await context.route(stable, route => route.fulfill({contentType:'image/png', body:art}));
  const {events} = await setup(page, {playlists:[{...creator,avatar:'replay-cover.jpg'}], artwork:{expiresAt:Date.now()+300000,urls:{'replay-cover.jpg':signed}}} as any);
  await page.goto('https://coverlane.app/artist/analytics_artist/');
  await page.getByRole('button', { name: 'About', exact: true }).click();
  await page.getByRole('button', { name: 'Music', exact: true }).click();
  await expect.poll(() => page.evaluate(() => (window as any).__qaPH?.sessionRecordingStarted())).toBe(true);
  await page.getByRole('button', { name: 'Play Analytics song', exact: true }).first().click();
  await expect.poll(() => events.map(e => e.event), { timeout: 15000 }).toContain('$snapshot');
  const recordedImages = () => {
    const urls: string[] = [];
    const visit = (node: any) => {
      if (!node || typeof node !== 'object') return;
      if (typeof node.data === 'string' && node.data.startsWith('\x1f\x8b')) visit(JSON.parse(gunzipSync(Buffer.from(node.data, 'latin1')).toString()));
      if (node.tagName === 'img' && node.attributes?.src) urls.push(node.attributes.src);
      for (const value of Object.values(node)) if (value && typeof value === 'object') Array.isArray(value) ? value.forEach(visit) : visit(value);
    };
    events.filter(e => e.event === '$snapshot').forEach(e => visit(e.properties.$snapshot_data));
    return urls;
  };
  await expect.poll(recordedImages).toContain(stable);
  expect(recordedImages()).not.toContain(signed);
  // Replay doesn't execute React's onError fallback. Reload its recorded URL
  // after expiring the storage token, exactly as a later replay viewer does.
  expired = true;
  const replay = await context.newPage();
  await replay.setContent(`<img src="${recordedImages().find(url => url === stable)}">`);
  await expect.poll(() => replay.locator('img').evaluate((el: HTMLImageElement) => el.naturalWidth)).toBeGreaterThan(0);
  await replay.close();
});
