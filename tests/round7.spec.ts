import { expect, test } from '@playwright/test';

test('Library retains its playlist, keeps square artwork, and exposes no import action', async ({ page }) => {
  await page.goto('/library');
  await page.getByRole('button', { name: 'View playlist _aaibelll__', exact: true }).click();
  await expect(page.getByTestId('creator-playlist')).toBeVisible();
  await page.getByRole('button', { name: 'Your Library', exact: true }).click();
  await expect(page.getByTestId('creator-playlist')).toBeVisible();
  await page.getByRole('button', { name: 'Your Library', exact: true }).click();
  await expect(page.getByTestId('creator-playlist')).toBeVisible();
  await page.getByRole('button', { name: 'Back to creator', exact: true }).click();
  await expect(page.getByTestId('library-screen')).toBeVisible();
  const row = page.getByRole('button', { name: 'View playlist _aaibelll__', exact: true });
  expect(await row.locator('div').evaluateAll(els => els.some(el => { const r=el.getBoundingClientRect(); return r.width === 64 && r.height === 64 && getComputedStyle(el).borderRadius === '4px'; }))).toBe(true);
  await page.getByRole('button', { name: 'Create from Library', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Import a creator' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Cancel menu', exact: true }).click();
  await page.screenshot({ path: '.data/previews/round7/library-square.png' });
});

test('appearance persists and the listener profile retains a banner above compact details', async ({ page }) => {
  const errors: string[]=[]; page.on('pageerror', e=>errors.push(e.message));
  await page.goto('/settings');
  await page.getByRole('radio', { name: 'Light mode', exact: true }).click();
  await expect(page.getByText('Settings and privacy', { exact: true })).toHaveCSS('color','rgb(17, 24, 32)');
  await page.reload();
  await expect(page.getByRole('radio', { name: 'Light mode', exact: true })).toHaveAttribute('aria-checked','true');
  await page.goto('/library');
  await expect(page.getByTestId('library-screen')).toHaveCSS('background-color','rgb(255, 255, 255)');
  await page.screenshot({ path: '.data/previews/round7/library-light.png' });
  await page.goto('/profile');
  await expect(page.getByRole('button', { name: 'Edit', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Manage', exact: true })).toBeVisible();
  await page.screenshot({ path: '.data/previews/round7/profile-light.png' });
  await page.getByRole('button', { name: 'Profile settings', exact: true }).click();
  await page.getByRole('radio', { name: 'Dark mode', exact: true }).click();
  await page.goto('/profile'); await page.screenshot({ path: '.data/previews/round7/profile-dark.png' });
  expect(errors).toEqual([]);
});

test('recommendations remain on the page background and selected songs highlight immediately', async ({ page }) => {
  await page.goto('/collection/liked-songs');
  const first = page.getByRole('button', { name: /^Preview recommended/ }).first();
  await first.click();
  await expect(first.locator('div').first()).toHaveCSS('color','rgb(144, 184, 240)');
  await first.scrollIntoViewIfNeeded();
  const surfaces = await first.evaluate(el => { const colors=[]; for(let p:Element|null=el;p;p=p.parentElement){ const color=getComputedStyle(p).backgroundColor;if(color!=='rgba(0, 0, 0, 0)') colors.push(color); }return colors; });
  expect(surfaces[0]).toBe('rgb(18, 18, 18)');
  await page.screenshot({ path: '.data/previews/round7/recommendations.png' });
});

test('Home discovery always advances at the end even after tapping repeat', async ({ page }) => {
  await page.goto('/'); await page.getByRole('button', { name:'Start discovery', exact:true }).click();
  await page.getByRole('button', { name:'Open now playing', exact:true }).click();
  for(let n=0;n<3;n++) await page.getByRole('button',{ name:'Repeat: all. Change repeat mode', exact:true }).click();
  await expect(page.getByRole('button',{ name:'Repeat: single. Change repeat mode', exact:true })).toHaveCount(0);
  for(let n=0;n<2;n++){
    const title=await page.getByTestId('current-track-title').innerText();
    const slider=page.getByRole('slider',{name:'Track position',exact:true});const b=(await slider.boundingBox())!;
    await page.mouse.move(b.x+b.width/2,b.y+b.height/2);await page.mouse.down();await page.mouse.move(b.x+b.width-7,b.y+b.height/2);await page.mouse.up();
    await expect(page.getByTestId('current-track-title')).not.toHaveText(title,{timeout:15000});
  }
});

test('creator invitation unlocks only creator management, with preview and publishing review', async ({ page }) => {
  let profile: any;
  await page.route('**/api/creator/claim',async route=>{
    const lib=await page.request.get('http://localhost:8787/api/library',{headers:{Authorization:route.request().headers()['authorization']}});
    profile=(await lib.json()).playlists[0];profile={...profile,tracks:profile.tracks.slice(0,2).map((t:object)=>({...t,publication:{status:'pending',kind:'uncertain',reason:'Preview required'}}))};
    await route.fulfill({json:{token:'test-only',username:profile.username,expiresAt:Date.now()+86400000,profile}});
  });
  await page.route('**/api/creator/tracks',async route=>{const data=route.request().postDataJSON();expect(data.username).toBeUndefined();profile.tracks=profile.tracks.map((t:any)=>t.id===data.trackId?{...t,publication:{...t.publication,status:data.status}}:t);await route.fulfill({json:profile});});
  await page.goto('/creator-access');await page.getByRole('textbox',{name:'Creator access code'}).fill('fixture-private-code');
  await page.getByRole('button',{name:'Access my creator profile'}).click();
  await page.getByRole('button',{name:'Manage my songs',exact:true}).click();
  await expect(page.getByRole('button',{name:/^Preview /})).toHaveCount(2);
  await page.getByRole('button',{name:/^Manage /}).first().click();
  await page.getByRole('button',{name:'Approve and publish song'}).click();
  await expect(page.getByRole('button',{name:/^Preview /})).toHaveCount(1);
});
