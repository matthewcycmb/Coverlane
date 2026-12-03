import { readFileSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { chromium, expect } from '@playwright/test';
const {supabaseUrl}=JSON.parse(readFileSync('src/lib/auth-config.json'));
const key=JSON.parse(readFileSync('.data/private/songify-supabase-keys.json')).find(k=>k.name==='service_role').api_key;
const admin=createClient(supabaseUrl,key,{auth:{persistSession:false,autoRefreshToken:false}});
const ok=r=>{if(r.error)throw r.error;return r.data};
const email=`network-${randomUUID()}@example.invalid`,password=randomUUID()+'Aa9!';
const root='.data/network-polish',checks=[],faults=[];let uid,browser,page,failure;
try{
 uid=ok(await admin.auth.admin.createUser({email,password,email_confirm:true})).user.id;
 ok(await admin.from('cl_profiles').upsert({user_id:uid,display_name:'Network QA'}));
 ok(await admin.from('cl_onboarding').upsert({user_id:uid,birthday:'2000-01-01',step:'complete',completed_at:new Date().toISOString()}));
 browser=await chromium.launch({channel:'chrome',args:['--mute-audio']});
 const context=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
 page=await context.newPage();page.setDefaultTimeout(30000);page.on('pageerror',e=>faults.push(e.message));
 await page.goto('http://localhost:4182/onboarding/login');
 await page.getByLabel('Email address').fill(email);await page.getByLabel('Password',{exact:true}).fill(password);await page.getByRole('button',{name:'Log in',exact:true}).click();
 await page.waitForURL('http://localhost:4182/');await expect(page.getByTestId('opening-fade')).toHaveCount(0);await expect(page.getByTestId('random-song-card')).toBeVisible({timeout:60000});
 // Cached completed onboarding must be usable before a cloud refresh responds.
 await page.route('**/rest/v1/cl_onboarding?*',async route=>{await new Promise(r=>setTimeout(r,10000));await route.abort().catch(()=>{})});
 const start=Date.now();await page.reload();
 await expect(page.getByTestId('opening-fade')).toHaveCount(0,{timeout:3300});
 await expect(page.getByTestId('random-song-card')).toBeVisible({timeout:500});
 checks.push({name:'Cached account opens without cloud refresh',ms:Date.now()-start});
 await page.screenshot({path:root+'/cached-launch.png'});
 // User sees cached artists while catalog connection fails, never an empty library.
 await page.route('**/functions/v1/songify/api/library',route=>route.abort('internetdisconnected'));
 await page.reload();await expect(page.getByTestId('opening-fade')).toHaveCount(0,{timeout:3300});await expect(page.getByTestId('random-song-card')).toBeVisible({timeout:1000});
 checks.push({name:'Cached library survives catalog outage'});
 await page.evaluate(()=>{const key='coverlane.auth.v1';const saved=JSON.parse(window.localStorage.getItem(key));saved.expires_at=Math.floor(Date.now()/1000)-10;window.localStorage.setItem(key,JSON.stringify(saved))});
 await page.route('**/auth/v1/token?*',route=>route.abort('internetdisconnected'));
 await page.reload();await expect(page.getByTestId('opening-fade')).toHaveCount(0,{timeout:3300});await expect(page.getByTestId('random-song-card')).toBeVisible({timeout:1000});
 await page.waitForTimeout(6000);await expect(page.getByTestId('random-song-card')).toBeVisible();
 checks.push({name:'Expired token plus offline refresh retains account UI'});

 await page.goto('http://localhost:4182/playlist/drumvibes.1');
 await expect(page.getByTestId('opening-fade')).toHaveCount(0,{timeout:3300});
 await page.getByRole('button',{name:/^Options for /}).first().click();
 await expect(page.getByTestId('menu-panel')).toBeVisible();await page.waitForTimeout(500);
 const p=await page.getByTestId('menu-panel').boundingBox();expect(p.height).toBeLessThan(650);expect(p.y+p.height).toBeLessThanOrEqual(844);
 await page.getByRole('button',{name:'Cancel menu'}).click();await expect(page.getByTestId('menu-panel')).toHaveCount(0);
 checks.push({name:'Menu fits content and dismisses'});
 expect(faults).toEqual([]);
}catch(e){failure=e.message;if(page)await page.screenshot({path:root+'/network-failure.png'}).catch(()=>{});throw e}
finally{await browser?.close();if(uid)ok(await admin.auth.admin.deleteUser(uid));writeFileSync(root+`/browser-${process.env.QA_PHASE||'after'}.json`,JSON.stringify({checks,faults,failure},null,2));console.log(JSON.stringify({checks,faults,failure}));}
