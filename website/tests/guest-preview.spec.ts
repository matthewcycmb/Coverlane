import { test, expect } from '@playwright/test';
import { renderPlayer, webCatalog } from '../lib/player.mjs';
import { mockPreviews, finishGuestPreview } from './preview-fixture';
const artist = { username:'preview_artist',name:'Preview artist',avatar:'/assets/coverlane-mark-v2.png',followers:'10K',monthlyListeners:1,creatorPlaylists:[],tracks:[1,2].map(id=>({id:String(id),title:`Preview song ${id}`,duration:65,likeCount:2000,artwork:'/assets/coverlane-mark-v2.png'})) };
const catalog={playlists:[artist]};
test.beforeEach(async ({page,baseURL})=>{
  await page.route(`${baseURL}/**`,async route=>{
    const url=new URL(route.request().url());
    if(url.pathname==='/api/catalog')return route.fulfill({json:webCatalog(catalog)});
    if(route.request().isNavigationRequest())return route.fulfill({contentType:'text/html',body:await renderPlayer({catalog,pathname:url.pathname,search:url.search})});
    return route.continue();
  });
});
test('guests listen immediately, stop at 30 seconds, and can replay or choose another preview',async({page})=>{
  const previews=await mockPreviews(page),fullStreams:string[]=[];
  page.on('request',r=>{if(r.url().endsWith('/web-player/stream'))fullStreams.push(r.url())});
  await page.goto('/artist/preview_artist/?view=songs');
  await expect(page.locator('.player-bar')).toBeHidden();
  await page.getByRole('button',{name:'Play Preview song 1',exact:true}).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect.poll(()=>page.evaluate(()=>(window as any).__previewAudio[0].currentTime)).toBeGreaterThan(0);
  await expect(page.locator('.player-bar')).toContainText('Preview · Preview artist');
  expect(await page.evaluate(()=>(window as any).__previewAudio[0].duration)).toBe(30);
  await finishGuestPreview(page);
  await expect(page.getByRole('heading',{name:'Keep listening with a free account'})).toBeVisible();
  expect(await page.evaluate(()=>(window as any).__previewAudio[0].paused)).toBe(true);
  // The next preview may be prepared, but it must never autoplay past the gate.
  await expect.poll(()=>previews).toEqual(['1','2']);
  await expect(page.locator('.current-title')).toContainText('Preview song 1');
  await page.keyboard.press('Escape');
  await page.getByRole('button',{name:'Play Preview song 1',exact:true}).click();
  await expect.poll(()=>page.evaluate(()=>(window as any).__previewAudio[0].currentTime)).toBeLessThan(2);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button',{name:'Play Preview song 2',exact:true}).click();
  await expect(page.locator('.current-title')).toContainText('Preview song 2');
  await expect.poll(()=>previews.length).toBe(2);
  expect(fullStreams).toEqual([]);
});
test('guest save and follow still require an account',async({page,isMobile})=>{
  await mockPreviews(page);
  await page.goto('/artist/preview_artist/?view=songs');
  await page.getByRole('button',{name:'Follow',exact:true}).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button',{name:'Play Preview song 1',exact:true}).click();
  if(isMobile) {
    await page.getByRole('button',{name:'Open now playing',exact:true}).click();
    await page.getByRole('button',{name:'Save current song to playlist',exact:true}).click();
  } else await page.getByRole('button',{name:'Save current song',exact:true}).click();
  const signup = page.getByRole('dialog', { name: 'Start listening with a free Coverlane account', exact: true });
  await expect(signup).toBeVisible();
  await expect(signup.getByRole('button',{name:'Sign up for free'})).toBeVisible();
});
test('the selected player and navigation stay joined through viewport resizing and scrolling',async({page,isMobile})=>{
  test.skip(!isMobile,'Mobile browser dock');
  await mockPreviews(page);
  await page.goto('/artist/preview_artist/?view=songs');
  await page.getByRole('button',{name:'Play Preview song 1',exact:true}).click();
  await expect(page.locator('.player-bar')).toBeVisible();
  for(const height of [844,760,700,664,700,760,844]) {
    await page.setViewportSize({width:390,height});
    await page.evaluate(()=>scrollTo(0,100));
    const player=await page.locator('.player-bar').boundingBox(),nav=await page.locator('.mobile-nav').boundingBox();
    expect(player!.y+player!.height).toBeCloseTo(nav!.y,0);
    expect(nav!.y+nav!.height).toBeCloseTo(height,0);
    expect(player!.height).toBe(64);
  }
});
