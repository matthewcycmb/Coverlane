// Screenshot helper: actual live page pixels through Kimi, never generated mockups.
// Only this dedicated tab is changed; personal browser chrome/library is excluded.
import { mkdir, writeFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import path from 'node:path';
import { parseProfile } from '../server/domain.mjs';
import { profileLink } from '../server/creator-outreach.mjs';
const username=parseProfile(process.argv[2]),dir=path.resolve(process.env.COVERLANE_OUTREACH_DIR || '.data/outreach',username);
const session=`coverlane-outreach-${username}`;
const bridge=async(action,args={})=>{
  const r=await fetch('http://127.0.0.1:10086/command',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,args,session}),signal:AbortSignal.timeout(45000)});
  const data=await r.json();if(!data.ok||data.error)throw new Error(data.error?.message || data.error || 'Kimi browser action failed.');return data.data;
};
await mkdir(dir,{recursive:true,mode:0o700});
try {
  await bridge('navigate',{url:profileLink(username),newTab:true,group_title:'Coverlane · Outreach previews'});
  let ready=false;
  let lastCheck;
  for(let i=0;i<30;i++) {
    const r=await bridge('evaluate',{code:`(() => {document.querySelectorAll('audio,video').forEach(m=>{m.muted=true;m.pause()});const p=document.querySelector('.artist-page');p?.querySelectorAll('img').forEach(i=>i.loading='eager');return {url:location.href,name:p?.querySelector('h1')?.textContent,images:[...p?.querySelectorAll('img')||[]].slice(0,6).map(i=>({loaded:i.complete,width:i.naturalWidth}))}})()`});
    lastCheck=r.value;
    if(lastCheck?.name&&lastCheck.images.length>=2&&lastCheck.images.every(i=>i.loaded&&i.width>0)) {ready=true;break;} await delay(1000);
  }
  if(!ready) throw new Error(`Artist preview did not finish loading; screenshot not attached. ${JSON.stringify(lastCheck)}`);
  const identity=await bridge('evaluate',{code:`(() => ({url:location.href,name:document.querySelector('.artist-page h1').textContent}))()`});
  if(!identity.value?.url?.startsWith(profileLink(username))) throw new Error('Wrong artist page opened.');
  await bridge('evaluate',{code:`(() => {const e=document.createElement('style');e.id='coverlane-preview-frame';e.textContent='.artist-page{position:fixed!important;inset:0!important;margin:0!important;width:100vw!important;max-width:none!important;height:100vh!important;overflow:auto!important;background:#111!important;z-index:2147483647!important}.artist-page .artist-hero{min-height:220px!important;padding:24px!important}.artist-page .artist-avatar{width:96px!important;height:96px!important}.artist-page .artist-hero h1{font-size:40px!important}.artist-page .artist-body{padding:24px!important}';document.head.appendChild(e);document.querySelector('.artist-page').scrollTop=0;return document.querySelector('.artist-page').getBoundingClientRect().height})()`});
  const files=[];
  for(const section of ['profile','playlist']) {
    if(section==='playlist') await bridge('evaluate',{code:`(() => {const p=document.querySelector('.artist-page');p.scrollTop=p.querySelector('.artist-hero').offsetHeight+100;return document.querySelector('.artist-page').getBoundingClientRect().height})()`});
    // Capturing a background tab can be its first composited frame after a
    // viewport change. Warm that frame before checking lazy-mounted row art;
    // otherwise an already-decoded image can still appear as a placeholder.
    await bridge('screenshot',{format:'jpeg',quality:25});
    await delay(750);
    // Reframing/scrolling can expose new lazy images, and refreshed signed URLs
    // can replace images after the initial page-ready check. Check the actual
    // visible artwork again before taking the full browser screenshot.
    let artworkReady=false;
    for(let i=0;i<30;i++) {
      const check=await bridge('evaluate',{code:`(() => {const images=[...document.querySelectorAll('.artist-page img')].filter(i=>{const r=i.getBoundingClientRect();return r.width>0&&r.height>0&&r.bottom>0&&r.top<innerHeight});images.forEach(i=>i.loading='eager');return images.length>0&&images.every(i=>i.complete&&i.naturalWidth>0)})()`});
      if(check.value===true) {artworkReady=true;break;} await delay(1000);
    }
    if(!artworkReady) throw new Error('Visible preview artwork is not loaded.');
    await delay(500);
    const shot=await bridge('screenshot',{format:'png'});
    if(!shot.data) throw new Error('Kimi returned no screenshot.');
    const file=path.join(dir,`live-${section}-preview.png`);
    await writeFile(file,Buffer.from(shot.data,'base64'),{mode:0o600});files.push(file);
  }
  console.log(JSON.stringify({username,name:identity.value.name,screenshots:files}));
} finally { await bridge('close_session').catch(()=>{}); }
