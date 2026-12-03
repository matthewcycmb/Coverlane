// Developer-only corrections. Usage: node scripts/music-labels.mjs labels.json
// Input: {"username":"...","trackId":"...","tags":["origin-language:hi","instrument:guitar"]}
// Use language:* only for a verified singing language; origin-language:* for
// an instrumental cover's original song. Never infer from a creator's name.
import fs from 'node:fs';
import { hostedClient } from '../server/outreach-hosted.mjs';
import { validMusicProfile } from '../supabase/functions/_shared/music-profile.ts';
const input=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
if(!/^[\w.]{1,30}$/.test(input.username)||!/^[\w-]{1,100}$/.test(input.trackId)||!Array.isArray(input.tags))throw Error('Invalid correction file');
const db=hostedClient();
const {data,error}=await db.from('cl_music_profiles').select('*').eq('username',input.username).eq('track_id',input.trackId).single();if(error)throw error;
const tags=input.tags.map(key=>({key,confidence:1,source:'reviewed'}));
const profile={...data.profile,tags:[...data.profile.tags.filter(t=>t.source!=='reviewed'),...tags]};
if(!validMusicProfile(profile))throw Error('Unsupported music labels');
const update=await db.from('cl_music_profiles').update({profile,status:'ready',lease_id:null,lease_until:null,updated_at:new Date().toISOString()}).eq('username',input.username).eq('track_id',input.trackId).eq('updated_at',data.updated_at).select('track_id');
if(update.error)throw update.error;if(update.data.length!==1)throw Error('Analysis changed; review and retry');
console.log('Reviewed recording labels saved. No media or creator profile changed.');
