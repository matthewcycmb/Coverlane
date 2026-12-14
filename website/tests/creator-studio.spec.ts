import { test, expect, type Page, type BrowserContext } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { renderPlayer, webCatalog } from '../lib/player.mjs';

async function fixture(context: BrowserContext, origin: string, admin = false) {
  const profile:any = { username:'studio_artist',name:'Studio artist',biography:'Original bio',avatar:'/assets/coverlane-mark-v2.png',banner:null,monthlyListeners:1,creatorPlaylists:[],tracks:[
    {id:'one',title:'First song',duration:30,likeCount:2000,artwork:'/assets/coverlane-mark-v2.png',publication:{status:'published'}},
    {id:'two',title:'Second song',duration:35,likeCount:2500,artwork:'/assets/coverlane-mark-v2.png',publication:{status:'published'}},
  ]};
  const requests:{operation:string;body:any}[]=[];let revoked=false; const grants:any[]=[];
  const user={id:'11111111-2222-4333-8444-555555555555',aud:'authenticated',role:'authenticated',email:'studio-qa@example.invalid',email_confirmed_at:'2026-12-02',app_metadata:{provider:'email'},user_metadata:{display_name:'Studio QA'},created_at:'2026-12-02'};
  const exp=Math.floor(Date.now()/1000)+3600;
  const token=[{alg:'HS256',typ:'JWT'},{sub:user.id,exp}].map(x=>Buffer.from(JSON.stringify(x)).toString('base64url')).join('.')+'.test';
  const session={user,access_token:token,refresh_token:'qa',expires_at:exp,expires_in:3600,token_type:'bearer'};
  const config=JSON.parse(readFileSync('website/auth.config.json','utf8'));
  await context.addInitScript(({session,key})=>localStorage.setItem(key,JSON.stringify(session)),{session,key:`sb-${new URL(config.supabaseUrl).hostname.split('.')[0]}-auth-token`});
  const catalog=()=>({playlists:[{...profile,tracks:profile.tracks.filter((t:any)=>t.publication.status==='published')} ]});
  await context.route(`${origin}/**`,async route=>{
    const u=new URL(route.request().url());
    if(u.pathname==='/api/catalog')return route.fulfill({json:webCatalog(catalog())});
    if(route.request().isNavigationRequest())return route.fulfill({contentType:'text/html',body:await renderPlayer({catalog:catalog(),pathname:u.pathname,search:u.search})});
    return route.continue();
  });
  await context.route('https://*.supabase.co/**',async route=>{
    const u=new URL(route.request().url());
    if(u.pathname==='/auth/v1/user')return route.fulfill({json:user});
    if(u.pathname==='/rest/v1/rpc/cl_listener_library')return route.fulfill({json:{profile:null,likes:[],follows:[],history:[],searches:[],playlists:[]}});
    const operation=u.pathname.split('/creator-console/')[1];
    if(!operation)return route.fulfill({json:{}});
    if(operation==='me')return route.fulfill({json:{isAdmin:admin,creators:revoked?[]:[{username:profile.username,name:profile.name}]}});
    if(operation==='grants'){
      if(route.request().method()==='GET')return route.fulfill({json:{grants}});
      const b=route.request().postDataJSON();requests.push({operation,body:b});
      if(b.action==='grant')grants.push({email:b.email,username:b.username,claimed:false,createdAt:new Date().toISOString()});else grants.splice(0);
      return route.fulfill({json:{ok:true}});
    }
    if(revoked||!operation.startsWith('creators/studio_artist/'))return route.fulfill({status:403,json:{error:'You do not have access to this creator.'}});
    const action=operation.split('/')[2];
    if(action==='me')return route.fulfill({json:{profile,artwork:{}}});
    const b=route.request().postDataJSON();requests.push({operation:action,body:b});
    if(action==='photo')return route.fulfill({json:{file:'owner-studio_artist-qa.jpg',artwork:{}}});
    if(action==='profile')Object.assign(profile,b);
    if(action==='track-details')Object.assign(profile.tracks.find((t:any)=>t.id===b.trackId),b);
    if(action==='tracks')profile.tracks.find((t:any)=>t.id===b.trackId).publication.status=b.status;
    if(action==='playlists'){
      if(b.remove)profile.creatorPlaylists=profile.creatorPlaylists.filter((p:any)=>p.id!==b.id);
      else if(b.id)profile.creatorPlaylists=profile.creatorPlaylists.map((p:any)=>p.id===b.id?{...p,...b}:p);
      else profile.creatorPlaylists.push({...b,id:'playlist-qa'});
    }
    return route.fulfill({json:{...profile,artwork:{}}});
  });
  return {profile,requests,revoke:()=>{revoked=true;}};
}
test('admin grants a specific email access and revokes it',async({page,context,baseURL})=>{
  const f=await fixture(context,baseURL!,true);await page.goto('/creator/access');
  await page.getByLabel('Account email').fill('real-artist@gmail.com');
  await page.getByRole('button',{name:'Grant access',exact:true}).click();
  await expect(page.locator('.studio-grants')).toContainText('real-artist@gmail.com');
  expect(f.requests[0].body).toEqual({action:'grant',username:'studio_artist',email:'real-artist@gmail.com'});
  await page.getByRole('button',{name:'Revoke access',exact:true}).click();
  await page.getByRole('dialog').getByRole('button',{name:'Confirm revoke'}).click();
  await expect(page.getByText('No email grants yet.')).toBeVisible();
});
test('creator edits profile, newline bio, images and playlist name; public view updates',async({page,context,baseURL},info)=>{
  const f=await fixture(context,baseURL!);await page.goto('/creator/studio_artist');
  await page.getByLabel('Creator name',{exact:true}).fill('Artist edited');
  await page.getByLabel('Bio',{exact:true}).fill('Line one\nContact: artist@example.com');
  await page.getByLabel('Main playlist name',{exact:true}).fill('My favorites');
  await page.getByLabel('Profile photo',{exact:true}).setInputFiles('website/assets/coverlane-mark-v2.png');
  await page.getByRole('button',{name:'Save profile'}).click();
  await expect.poll(()=>f.profile.name).toBe('Artist edited');
  expect(f.profile.biography).toBe('Line one\nContact: artist@example.com');expect(f.profile.avatar).toBe('owner-studio_artist-qa.jpg');
  await expect(page.getByRole('button',{name:'Save profile'})).toBeEnabled();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  await page.screenshot({path:`/tmp/coverlane-studio-${info.project.name}.png`,fullPage:true});
  await page.getByRole('link',{name:'View public profile'}).click();
  await expect(page.getByRole('heading',{name:'Artist edited',exact:true})).toBeVisible();
  await page.goto('/artist/studio_artist/?view=songs');
  await expect(page.getByRole('heading',{name:'My favorites',exact:true})).toBeVisible();
});
test('creator edits songs, builds an ordered public playlist and deletes just the playlist',async({page,context,baseURL})=>{
  const f=await fixture(context,baseURL!);await page.goto('/creator/studio_artist');
  await page.getByRole('tab',{name:'Songs',exact:true}).click();
  await page.getByRole('button',{name:'Edit First song',exact:true}).click();
  await page.getByLabel('Song name',{exact:true}).fill('New song title');
  await page.getByRole('button',{name:'Save song',exact:true}).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);await expect(page.locator('.studio-song-list')).toContainText('New song title');
  await page.getByRole('tab',{name:'Playlists',exact:true}).click();
  await page.locator('.creator-studio').getByRole('button',{name:'Create playlist',exact:true}).click();
  await page.getByLabel('Playlist name',{exact:true}).fill('My live set');
  await page.getByLabel('Description',{exact:true}).fill('A few favorites.');
  await page.getByRole('checkbox',{name:'New song title'}).check();
  await page.getByRole('checkbox',{name:'Second song'}).check();
  await page.getByRole('button',{name:'Move song 2 up',exact:true}).click();
  await page.getByRole('button',{name:'Save playlist',exact:true}).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(f.profile.creatorPlaylists[0].trackIds).toEqual(['two','one']);
  await page.getByRole('button',{name:'Edit playlist My live set',exact:true}).click();
  await page.getByRole('button',{name:'Delete playlist',exact:true}).click();
  await page.getByRole('button',{name:'Confirm delete playlist',exact:true}).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);expect(f.profile.creatorPlaylists).toHaveLength(0);expect(f.profile.tracks).toHaveLength(2);
});
test('revoked access rejects an already open editor and cross-creator URLs have no controls',async({page,context,baseURL})=>{
  const f=await fixture(context,baseURL!);await page.goto('/creator/studio_artist');
  await page.getByLabel('Creator name',{exact:true}).fill('Must not save');f.revoke();
  await page.getByRole('button',{name:'Save profile',exact:true}).click();
  await expect(page.getByRole('alert')).toContainText('You do not have access');expect(f.profile.name).toBe('Studio artist');
  await page.goto('/creator/another_artist');await expect(page.getByText('No access to this creator',{exact:true})).toBeVisible();
  await expect(page.getByRole('button',{name:'Save profile'})).toHaveCount(0);
  await page.goto('/creator/access');await expect(page.getByText('Administrator access required')).toBeVisible();
});
