import { readFile, writeFile, copyFile } from 'node:fs/promises';
import path from 'node:path';
import { parseProfile } from '../server/domain.mjs';
import { OUTREACH_SENDER, OUTREACH_VERSION, publicContacts, selectCover, composeOutreach, readState, saveState, withOutreachLock, digest, assertDraftReady, gmailPayload } from '../server/creator-outreach.mjs';
import { ensureHostedCreator, verifyPublicCreator } from '../server/outreach-hosted.mjs';

const [command,input,...args]=process.argv.slice(2);
const allowed=['prepare','prepare-profile','status','attach','compose-manual','payload','begin-draft','record-draft','reconcile'];
if(!allowed.includes(command)||!input) {
  console.log('npm run outreach -- prepare <instagram-profile>\nnpm run outreach -- prepare-profile <instagram-profile>\nnpm run outreach -- status <profile>\nnpm run outreach -- attach <profile> <preview.png> [playlist.png]\nnpm run outreach -- payload <profile>\nnpm run outreach -- begin-draft <profile> <gmail-duplicate-check.json>\nnpm run outreach -- record-draft <profile> <verified-gmail-receipt.json>');
  process.exit(command?1:0);
}
const username=parseProfile(input), root=path.resolve(process.env.COVERLANE_OUTREACH_DIR || '.data/outreach'),dir=path.join(root,username);
await withOutreachLock(dir,async()=>{
  const state=await readState(dir);
  const save=()=>saveState(dir,state);
  try {
    if(command==='prepare'||command==='prepare-profile') {
      if(state.draft||state.draftIntent) throw new Error('Existing or pending draft: inspect status and Gmail; do not create another.');
      if(state.stage==='cancelled'||state.import?.cancelled) throw new Error('This creator was cancelled. Inspect the saved cancellation before starting any work.');
      Object.assign(state,{username,version:OUTREACH_VERSION,createdAt:state.createdAt || new Date().toISOString(),stage:'importing'});await save();
      const prepared=await ensureHostedCreator(username,dir,state,{stageOnly:command==='prepare-profile'});
      if(command==='prepare-profile') {
        // Keep old errors/evidence until the full import is actually verified.
        console.log(JSON.stringify({username,staged:!!prepared.reviewOnly,alreadyPublic:!prepared.reviewOnly,directory:dir,profileLookupOnly:true}));return;
      }
      state.stage='verifying';await save();
      const {profile,verification}=await verifyPublicCreator(username);
      let evidence={};
      try {const saved=JSON.parse(await readFile(path.join(dir,'public-contact-evidence.json'),'utf8'));if(saved.username===username)evidence=saved;}
      catch(error) {if(error.code!=='ENOENT')throw error;}
      const contacts=publicContacts({...profile,...evidence}),cover=selectCover(profile.tracks,state.cover?.id);
      state.verification=verification;state.name=profile.name;state.contacts=contacts;
      state.contact=contacts.length===1?contacts[0]:null;
      state.cover={id:cover.id,title:cover.title,url:cover.sourceUrl};
      state.stage=state.contact?'awaiting_previews':'needs_contact';
      // A new verified snapshot invalidates old screenshots/message, but keeps
      // the randomly chosen cover stable across normal retries.
      delete state.message;delete state.attachments;delete state.error;
      await save();
    } else if(command==='attach') {
      if(!state.verification||!state.contact||state.draft||state.draftIntent) throw new Error('Prepare and resolve contact information before attaching previews.');
      if(!args.length||args.length>3) throw new Error('Provide one to three actual profile/playlist screenshots.');
      const attachments=[];
      for(const [i,file] of args.entries()) {
        const bytes=await readFile(file);
        const png=bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
        const jpeg=bytes[0]===255&&bytes[1]===216;
        if((!png&&!jpeg)||bytes.length<1000||bytes.length>8*1024*1024) throw new Error('Preview must be a PNG/JPEG between 1 KB and 8 MB.');
        const destination=path.join(dir,`coverlane-${username}-${i===0?'profile':'playlist-'+i}.${png?'png':'jpg'}`);
        if(path.resolve(file)!==destination) await copyFile(file,destination);
        attachments.push({path:destination,sha256:digest(bytes),bytes:bytes.length,filename:path.basename(destination)});
      }
      state.attachments=attachments;state.version=OUTREACH_VERSION;
      state.draftPreferences={...state.draftPreferences,manualAttachments:false};
      state.message=composeOutreach({name:state.name,greetingName:state.greetingName,artistType:state.artistType,attachmentCount:attachments.length});
      state.stage='ready_to_draft';await save();
      await writeFile(path.join(dir,'email.txt'),state.message.text,{mode:0o600});
      await writeFile(path.join(dir,'email.html'),state.message.html,{mode:0o600});
    } else if(command==='compose-manual') {
      if(!state.verification||!state.contact||state.draft||state.draftIntent) throw new Error('Prepare and resolve contact information before composing a draft.');
      if(args.length!==1||!args[0].trim()) throw new Error('Provide the creator’s verified name for the greeting.');
      state.greetingName=args[0].replace(/[\r\n]+/g,' ').trim();
      state.attachments=[];state.version=OUTREACH_VERSION;
      state.draftPreferences={...state.draftPreferences,manualAttachments:true,recordedAt:new Date().toISOString()};
      state.message=composeOutreach({name:state.greetingName,greetingName:state.greetingName,artistType:state.artistType,attachmentCount:0,manualAttachments:true});
      state.stage='ready_to_draft';await save();
      await writeFile(path.join(dir,'email.txt'),state.message.text,{mode:0o600});
      await writeFile(path.join(dir,'email.html'),state.message.html,{mode:0o600});
    } else if(command==='payload'||command==='begin-draft') {
      assertDraftReady(state);
      for(const file of state.attachments) if(digest(await readFile(file.path))!==file.sha256) throw new Error('A preview changed since verification. Attach it again.');
      if(command==='begin-draft') {
        const check=JSON.parse(await readFile(args[0],'utf8'));
        const checkedAt=Date.parse(check.checkedAt);
        if(check.account!==OUTREACH_SENDER||check.username!==username||check.recipient!==state.contact.email||!Array.isArray(check.matches)||check.matches.length||!Number.isFinite(checkedAt)||Date.now()<checkedAt||Date.now()-checkedAt>300000) throw new Error('A fresh, empty Gmail duplicate search is required.');
        state.draftIntent={startedAt:new Date().toISOString(),recipient:state.contact.email,subject:state.message.subject,bodyHash:digest(state.message.text)};
        state.stage='draft_pending';await save();
      }
      console.log(JSON.stringify(gmailPayload(state),null,2));return;
    } else if(command==='reconcile') {
      const check=JSON.parse(await readFile(args[0],'utf8'));
      const checkedAt=Date.parse(check.checkedAt),startedAt=Date.parse(state.draftIntent?.startedAt);
      if(!state.draftIntent||state.draft||check.account!==OUTREACH_SENDER||check.username!==username||check.recipient!==state.contact.email||!Array.isArray(check.matches)||check.matches.length||!Number.isFinite(checkedAt)||checkedAt<startedAt+60000||Date.now()-checkedAt>300000) throw new Error('Reconcile the pending attempt with a new Gmail search at least one minute after it started.');
      delete state.draftIntent;delete state.error;state.stage='ready_to_draft';await save();
    } else if(command==='record-draft') {
      const receipt=JSON.parse(await readFile(args[0],'utf8'));
      if(!state.draftIntent) throw new Error('No pending draft exists.');
      if(receipt.account!==OUTREACH_SENDER||receipt.to!==state.contact.email||receipt.subject!==state.message.subject||!receipt.id||!receipt.messageId||receipt.bodyHash!==digest(state.message.text)||!receipt.isDraft||receipt.isSent||!Array.isArray(receipt.attachments)||receipt.attachments.length!==state.attachments.length||(!state.attachments.length&&state.draftPreferences?.manualAttachments!==true)||state.attachments.some(f=>!receipt.attachments.some(a=>a.filename===f.filename&&a.bytes===f.bytes))) throw new Error('Gmail read-back did not match the expected unsent message and attachments.');
      state.draft={...receipt,verifiedAt:new Date().toISOString()};delete state.draftIntent;delete state.error;state.stage='drafted';await save();
    }
    console.log(JSON.stringify({username,stage:state.stage,name:state.name,contact:state.contact?.email,contactCandidates:state.contacts,tracks:state.verification?.tracks,preview:state.verification?.profileUrl,cover:state.cover,attachments:state.attachments?.map(f=>f.filename),draft:state.draft?.id,error:state.error,directory:dir},null,2));
  } catch(error) {
    state.error=String(error.message).replace(/https?:\/\/\S+/g,'[URL]').slice(0,300);await save();
    console.error(state.error);process.exitCode=1;
  }
});
