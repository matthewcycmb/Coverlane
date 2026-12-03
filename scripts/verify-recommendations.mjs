// Isolated QA account; never sends an email or plays audible laptop audio.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { randomUUID } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { chromium } from '@playwright/test';
import { hostedClient, BACKEND } from '../server/outreach-hosted.mjs';
const config=JSON.parse(fs.readFileSync('src/lib/auth-config.json'));
const admin=hostedClient(), client=createClient(BACKEND,config.supabaseKey,{auth:{persistSession:false,autoRefreshToken:false}});
const must=r=>{if(r.error)throw r.error;return r.data};
let uid,browser,page;
const report={checks:[],errors:[]};
try {
 const email=`recommendations-${randomUUID()}@example.invalid`,password=randomUUID()+'Aa9!';
 uid=must(await admin.auth.admin.createUser({email,password,email_confirm:true})).user.id;
 const session=must(await client.auth.signInWithPassword({email,password})).session;
 must(await admin.from('cl_onboarding').upsert({user_id:uid,birthday:'2000-01-01',terms_version:'2026-11-30',artists:['_aaibelll__','zyrax.05','nittii_nn'],sounds:['guitar'],step:'complete',completed_at:new Date().toISOString()}));
 must(await client.rpc('cl_taste_update',{details:{languages:['hi']}}));
 const query=async body=>{const r=await fetch(`${BACKEND}/functions/v1/recommendations`,{method:'POST',headers:{apikey:config.supabaseKey,Authorization:`Bearer ${session.access_token}`,'Content-Type':'application/json'},body:JSON.stringify(body)});const d=await r.json();assert.equal(r.status,200,JSON.stringify(d));return d;};
 const ranking=await query({surface:'home',session:42});assert.ok(ranking.songs.length>0);report.checks.push(`Authenticated live ranking: ${ranking.songs.length} songs`);
 const first=ranking.songs[0], key=first.username+'/'+first.trackId;
 must(await client.rpc('cl_taste_update',{details:{hidden:[key]}}));
 assert.ok(!(await query({surface:'home',session:42})).songs.some(s=>s.username+'/'+s.trackId===key));report.checks.push('Hidden songs excluded by live service');
 const event={...first,id:randomUUID(),at:Date.now(),heardMs:12000,durationMs:30000,coverage:.4,reason:'progress',manual:true,context:'verification'};
 must(await client.rpc('cl_record_listens',{events:[event,event]}));assert.equal(must(await client.from('cl_listening_events').select('*')).length,1);
 must(await client.rpc('cl_taste_update',{details:{reset:true}}));must(await client.rpc('cl_record_listens',{events:[event]}));assert.equal(must(await client.from('cl_listening_events').select('*')).length,0);report.checks.push('Live duplicate upload and reset replay protection');
 browser=await chromium.launch({channel:'chrome',headless:true,args:['--mute-audio']});
 const context=await browser.newContext({viewport:{width:390,height:844}});
 await context.addInitScript(session=>{localStorage.setItem('coverlane.auth.v1',JSON.stringify(session));HTMLMediaElement.prototype.play=async function(){this.muted=true;};},session);
 page=await context.newPage();page.setDefaultTimeout(20000);page.setDefaultNavigationTimeout(60000);page.on('pageerror',e=>report.errors.push(e.message));
 page.on('requestfailed',r=>{if(r.url().includes('/api/library'))console.log('LIBRARY FAILURE',new URL(r.url()).origin,r.failure());});
 page.on('response',r=>{if(r.url().includes('/api/library'))console.log('LIBRARY RESPONSE',new URL(r.url()).origin,r.status());});
 await page.goto('http://localhost:8085/settings',{waitUntil:'domcontentloaded'});
 await page.getByRole('checkbox',{name:'Hindi',exact:true}).waitFor({timeout:60000});
 await page.getByRole('checkbox',{name:'Korean',exact:true}).click();
 await page.waitForFunction(()=>{const key=Object.keys(localStorage).find(k=>k.startsWith('coverlane.taste.v1.'));return key&&JSON.parse(localStorage.getItem(key)).languages.includes('ko');});
 await page.screenshot({path:'.data/recommendations/settings-language.png',fullPage:true});
 await page.waitForTimeout(17000);
 assert.ok(must(await client.from('cl_taste').select('languages').single()).languages.includes('ko'));report.checks.push('Mobile settings render, tap and synchronize languages');
 console.log('Preference sync verified; checking history control');
 const learn=page.getByLabel('Learn from listening history',{exact:true});
 await learn.click();await page.waitForTimeout(16000);assert.equal(must(await client.from('cl_taste').select('learning').single()).learning,false);report.checks.push('History learning opt-out persists');
 let offline=true;await page.route(BACKEND+'/rest/v1/**',route=>offline?route.abort('internetdisconnected'):route.continue());
 await page.getByRole('checkbox',{name:'Tamil',exact:true}).click();
 await page.reload({waitUntil:'domcontentloaded'});
 await page.getByRole('checkbox',{name:'Tamil',exact:true}).waitFor();
 assert.ok(await page.evaluate(uid=>JSON.parse(localStorage.getItem('coverlane.taste.v1.'+uid)).languages.includes('ta'),uid));
 const tint=async name=>page.getByRole('checkbox',{name,exact:true}).evaluate(e=>getComputedStyle(e).backgroundColor);
 assert.notEqual(await tint('Tamil'),await tint('English'));
 offline=false;await page.reload({waitUntil:'domcontentloaded'});
 await page.getByRole('checkbox',{name:'Tamil',exact:true}).waitFor();
 await page.waitForTimeout(3000);assert.ok(must(await client.from('cl_taste').select('languages').single()).languages.includes('ta'));report.checks.push('Offline preference edits survive reload and synchronize on reconnect');
 await page.goto('http://localhost:8085/',{waitUntil:'domcontentloaded'});
 await page.waitForTimeout(8000);console.log('HOME DIAGNOSTIC',JSON.stringify({url:page.url(),text:(await page.locator('body').innerText()).slice(0,1200)}));
 await page.getByTestId('home-artist-grid').waitFor({timeout:20000});
 await page.screenshot({path:'.data/recommendations/home.png'});report.checks.push('Personalized Home renders with live catalog');
 // Separate reload at the optional onboarding page, using only the QA account.
 must(await admin.from('cl_onboarding').update({step:'languages',completed_at:null}).eq('user_id',uid));
 await page.goto('http://localhost:8085/onboarding/languages',{waitUntil:'domcontentloaded'});
 await page.getByText('Music you connect with.',{exact:true}).waitFor({timeout:30000});
 await page.getByRole('checkbox',{name:'Hindi',exact:true}).waitFor();
 await page.getByTestId('opening-fade').waitFor({state:'hidden',timeout:10000});
 await page.screenshot({path:'.data/recommendations/onboarding-languages.png',fullPage:true});
 await page.getByRole('button',{name:'Continue',exact:true}).click();
 await page.getByText('Your first playlist',{exact:true}).waitFor({timeout:30000});report.checks.push('Onboarding language screen continues into first-playlist flow');
 assert.deepEqual(report.errors,[]);
} catch(e) {
 if(page){console.log({url:page.url(),body:(await page.locator('body').innerText()).slice(0,1800)});await page.screenshot({path:'.data/recommendations/verification-failure.png'}).catch(()=>{});}
 throw e;
} finally {
 await browser?.close();if(uid)must(await admin.auth.admin.deleteUser(uid));
 report.cleanedUp=true;fs.writeFileSync('.data/recommendations/live-verification.json',JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));
}
