import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { renderPlayer, webCatalog } from '../lib/player.mjs';
import { captureAudio, serveWave } from './preview-fixture';
const artist={username:'monthly_artist',name:'Monthly artist',avatar:'/assets/coverlane-mark-v2.png',monthlyListeners:7,followers:'10K',creatorPlaylists:[],tracks:[1,2].map(id=>({id:String(id),title:`Monthly song ${id}`,duration:30,likeCount:2000,artwork:'/assets/coverlane-mark-v2.png'}))};
const catalog={playlists:[artist]};
async function setup(page:Page,origin:string,signedIn=false) {
  await captureAudio(page);
  const plays:any[]=[],sources:any[]=[];let count=7,failPlay=false,polls=0,failCount=false,attempts=0;
  const visitors=new Set<string>();
  const config=JSON.parse(readFileSync('website/auth.config.json','utf8'));
  const user={id:'11111111-2222-4333-8444-555555555555',aud:'authenticated',role:'authenticated',email:'listener-qa@example.invalid',app_metadata:{},user_metadata:{},created_at:'2026-12-02'};
  if(signedIn) {
    const exp=Math.floor(Date.now()/1000)+3600,token=[{alg:'HS256',typ:'JWT'},{sub:user.id,exp}].map(x=>Buffer.from(JSON.stringify(x)).toString('base64url')).join('.')+'.test';
    await page.addInitScript(({key,session})=>localStorage.setItem(key,JSON.stringify(session)),{key:`sb-${new URL(config.supabaseUrl).hostname.split('.')[0]}-auth-token`,session:{user,access_token:token,refresh_token:'qa',expires_at:exp,expires_in:3600,token_type:'bearer'}});
  }
  await page.route(`${origin}/**`,async r=>{
    const u=new URL(r.request().url());
    if(u.pathname==='/api/catalog')return r.fulfill({json:webCatalog(catalog)});
    if(u.pathname==='/listener-audio.wav')return serveWave(r);
    if(r.request().isNavigationRequest())return r.fulfill({contentType:'text/html',body:await renderPlayer({catalog,pathname:u.pathname,search:u.search})});
    return r.continue();
  });
  await page.route('https://*.supabase.co/**',async r=>{
    const path=new URL(r.request().url()).pathname;
    if(path==='/auth/v1/user')return r.fulfill({json:user});
    if(path==='/rest/v1/rpc/cl_listener_library')return r.fulfill({json:{profile:null,likes:[],follows:[],history:[],searches:[],playlists:[]}});
    if(path.endsWith('/listeners')) { polls++;return r.fulfill({json:{monthlyListeners:count,observedAt:new Date().toISOString()}}); }
    if(path.endsWith('/listen')) {
      attempts++;
      if(failCount)return r.fulfill({status:503,json:{error:'Temporary outage'}});
      const body=r.request().postDataJSON();plays.push({...body,authenticated:!!r.request().headers().authorization});
      if(!visitors.has(body.visitorId)){visitors.add(body.visitorId);count++}
      return r.fulfill({json:{monthlyListeners:count,observedAt:new Date().toISOString()}});
    }
    if(path.endsWith('/preview')||path.endsWith('/stream')) {
      const body=r.request().postDataJSON();sources.push(body);
      if(failPlay)return r.fulfill({status:503,json:{error:'Could not load song'}});
      return r.fulfill({json:{audio:`${origin}/listener-audio.wav`,video:null,receipt:`receipt-${body.id}`,expiresAt:Date.now()+600000}});
    }
    return r.fulfill({json:{}});
  });
  // Public listener numbers must work even when optional analytics is blocked.
  await page.route('**/*posthog*/**',r=>r.abort());
  return {plays,sources,visitors,get polls(){return polls},get attempts(){return attempts},setCount:(n:number)=>{count=n},failPlay:()=>{failPlay=true},failCount:()=>{failCount=true}};
}
async function expectCount(page:Page,mobile:boolean,value:number) {
  if(mobile)await expect(page.locator('.profile-stats > div').filter({has:page.getByText('Monthly listeners',{exact:true})}).locator('dd')).toHaveText(String(value));
  else {
    await expect(page.locator('.artist-listeners dd')).toHaveText(value.toLocaleString('en-US'));
    await page.getByRole('button',{name:'About',exact:true}).click();
    await expect(page.locator('.about-artist')).toContainText(`${value} monthly listeners on Coverlane`);
    await page.getByRole('button',{name:'Music',exact:true}).click();
  }
}
test('guest playback updates immediately, repeats deduplicate and reload keeps the browser identity',async({page,baseURL,isMobile})=>{
  const f=await setup(page,baseURL!);await page.goto('/artist/monthly_artist/');
  await expectCount(page,isMobile,7);expect(f.plays).toHaveLength(0);
  await page.getByRole('button',{name:'Play Monthly song 1',exact:true}).click();
  await expect.poll(()=>page.evaluate(()=>(window as any).__previewAudio[0].currentTime)).toBeGreaterThan(0);
  await expectCount(page,isMobile,8);expect(f.plays[0].authenticated).toBe(false);expect(f.plays[0].receipt).toBe('receipt-1');
  const visitor=f.plays[0].visitorId;
  await page.getByRole('button',{name:'Play Monthly song 2',exact:true}).click();
  await expect.poll(()=>f.plays.length).toBe(2);await expectCount(page,isMobile,8);
  await page.reload();await expectCount(page,isMobile,8);
  await page.getByRole('button',{name:'Play Monthly song 1',exact:true}).click();
  await expect.poll(()=>f.plays.length).toBe(3);expect(f.plays[2].visitorId).toBe(visitor);expect(f.visitors.size).toBe(1);
});
test('failed playback does not count and never requires signup to try a preview',async({page,baseURL,isMobile})=>{
  const f=await setup(page,baseURL!);f.failPlay();await page.goto('/artist/monthly_artist/');
  await page.getByRole('button',{name:'Play Monthly song 1',exact:true}).click();
  await expect(page.getByText('Could not load song',{exact:true})).toBeVisible();
  expect(f.plays).toHaveLength(0);await expectCount(page,isMobile,7);await expect(page.getByRole('dialog')).toHaveCount(0);
});
test('another visitor is reflected automatically when returning to the profile',async({page,baseURL,isMobile})=>{
  const f=await setup(page,baseURL!);await page.goto('/artist/monthly_artist/');await expectCount(page,isMobile,7);
  f.setCount(12);const previous=f.polls;
  await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
  await expect.poll(()=>f.polls).toBeGreaterThan(previous);await expectCount(page,isMobile,12);
});
test('authenticated playback counts with account credentials while next-song prefetch never counts',async({page,baseURL,isMobile})=>{
  const f=await setup(page,baseURL!,true);await page.goto('/artist/monthly_artist/');
  await page.getByRole('button',{name:'Play Monthly song 1',exact:true}).click();
  await expect.poll(()=>f.plays.length).toBe(1);await expectCount(page,isMobile,8);
  expect(f.plays[0].authenticated).toBe(true);await expect.poll(()=>f.sources.length).toBeGreaterThan(1);expect(f.plays).toHaveLength(1);
});
test('a counter outage retries once without interrupting audio or showing an error',async({page,baseURL})=>{
  const f=await setup(page,baseURL!);f.failCount();await page.goto('/artist/monthly_artist/');
  await page.getByRole('button',{name:'Play Monthly song 1',exact:true}).click();
  await expect.poll(()=>f.attempts).toBe(2);
  await expect.poll(()=>page.evaluate(()=>(window as any).__previewAudio[0].currentTime)).toBeGreaterThan(1);
  expect(await page.evaluate(()=>(window as any).__previewAudio[0].paused)).toBe(false);
  await expect(page.getByRole('alert')).toHaveCount(0);
});
test('a delayed profile count cannot overwrite a newly acknowledged play',async({page,baseURL,isMobile})=>{
  const f=await setup(page,baseURL!);
  let release:()=>void=()=>{},waiting=false;
  const hold=new Promise<void>(resolve=>{release=resolve});
  await page.route('**/web-player/listeners',async r=>{
    waiting=true;await hold;
    // Even an inaccurate clock in an older response must not undo this play.
    await r.fulfill({json:{monthlyListeners:7,observedAt:new Date(Date.now()+10000).toISOString()}});
  });
  await page.goto('/artist/monthly_artist/');await expect.poll(()=>waiting).toBe(true);
  await page.getByRole('button',{name:'Play Monthly song 1',exact:true}).click();
  await expect.poll(()=>f.plays.length).toBe(1);await expectCount(page,isMobile,8);
  const response=page.waitForResponse('**/web-player/listeners');release();await response;
  await expectCount(page,isMobile,8);
});
test('a visible profile refreshes its count after 30 seconds without another click',async({page,baseURL,isMobile})=>{
  const f=await setup(page,baseURL!);await page.clock.install();await page.goto('/artist/monthly_artist/');
  await expect.poll(()=>f.polls).toBe(1);await expectCount(page,isMobile,7);f.setCount(15);
  await page.clock.fastForward(30001);
  await expect.poll(()=>f.polls).toBe(2);await expectCount(page,isMobile,15);
});
