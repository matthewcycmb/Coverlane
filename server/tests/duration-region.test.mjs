import test from 'node:test';import assert from 'node:assert/strict';
import { publicTrack, withCreatorPolicy, engagementCount } from '../../supabase/functions/_shared/catalog.mjs';
import { publicProfile, mayReadMedia } from '../../supabase/functions/songify/handler.mjs';
import { candidatesFor, rankMusic } from '../../supabase/functions/_shared/recommendation-engine.ts';
import { regionalTracks,regionalPreference } from '../../supabase/functions/_shared/region-preferences.ts';
import { recommendationHandler } from '../../supabase/functions/recommendations/handler.ts';
import { syncCreator } from '../cloud-sync-worker.mjs';
import { normalizeMedia } from '../domain.mjs';
import { musicFeatures } from '../../supabase/functions/_shared/music-profile.ts';
const song=(id,caption,likeCount=1000,duration=20)=>({id,title:id,caption,likeCount,duration,audio:`${id}.m4a`,video:`${id}.mp4`,artwork:`${id}.jpg`,publication:{status:'published'}});
test('20-second boundary protects catalogs, saved creator playlists and public media even after manual approval',()=>{
 const tracks=[19.999,20,20.001,0,null,undefined,'25',NaN,Infinity].map((d,i)=>({...song(String(i),'',5000,d),duration:d,publication:{status:'published',reviewedAt:'today'}}));
 const p={username:'a',tracks,creatorPlaylists:[{id:'mix',trackIds:tracks.map(t=>t.id)}]};
 assert.deepEqual(publicProfile(p).tracks.map(t=>t.id),['1','2']);assert.deepEqual(publicProfile(p).creatorPlaylists[0].trackIds,['1','2']);
 for(let i=0;i<tracks.length;i++)assert.equal(mayReadMedia([p],`${i}.m4a`),[1,2].includes(i));
 assert.equal(mayReadMedia([p],'0.m4a','a'),true,'Owner can inspect a withheld recording');
});
test('Bloodydrums imports hidden/low likes and orders by views, without weakening any other account',()=>{
 const tracks=[{...song('likes','',900000),viewCount:100},{...song('views','',null),viewCount:100000},{...song('short','',null,19),viewCount:999999},{...song('unknown','',null),viewCount:null}];
 const p=publicProfile({username:'_bloodydrums_',tracks});assert.deepEqual(p.tracks.map(t=>t.id),['views','likes','unknown']);
 assert.ok(p.tracks.every(t=>t.rankingMetric==='views'));
 assert.equal(publicTrack(withCreatorPolicy(tracks[1],'another')),false);
 assert.equal(publicTrack({...tracks[1],creatorUsername:'another',rankingMetric:'views'}),false);
 assert.equal(publicTrack(withCreatorPolicy({...tracks[1],creatorUsername:'_bloodydrums_',rankingMetric:'views'},'another')),false,'Canonical profile identity prevents a leaked exception');
 assert.equal(engagementCount(withCreatorPolicy(tracks[1],'_bloodydrums_')),100000);
 const pool=candidatesFor([{username:'_bloodydrums_',tracks}],true);assert.deepEqual(pool.map(c=>c.track.id),['views','likes','unknown']);
});
test('translated or ambiguous works do not inherit an incorrect regional default',()=>{
 assert.equal(musicFeatures({id:'snow',title:'Spring Snow'}).has('origin-language:ko'),false);
 assert.equal(musicFeatures({id:'10cm',title:'Spring Snow — 10cm'}).has('origin-language:ko'),true);
 const translated=song('Renai Circulation (English Version)','');
 assert.equal(regionalTracks([translated],{deviceMarket:{region:'JP'}}).length,0);
 const reviewed={...translated,music:{version:'reviewed',tags:[{key:'language:en',source:'reviewed',confidence:1}]}};
 assert.equal(regionalTracks([reviewed],{deviceMarket:{region:'CA'}}).length,1);
 assert.equal(regionalTracks([reviewed],{deviceMarket:{region:'JP'}}).length,0);
});
const creators=[
 {username:'indian_creator',tracks:[song('Treat You Better','#guitar',40000),song('hindi','#hindicover',90000)]},
 {username:'korean_creator',tracks:[song('The One That Got Away','#guitar',30000),song('ko','#koreancover',800000)]},
 {username:'other',tracks:[song('unknown','English caption about my morning',999999),song('ta','#tamilmusic',10000),song('remix','#hindicover #englishcover',200000)]},
];
test('English country defaults admit English repertoire by any creator and never English captions alone',()=>{
 const c=candidatesFor(creators,true),input={deviceMarket:{region:'CA',language:'en'}};
 const ranked=rankMusic(c,input,{home:true});assert.deepEqual(new Set(ranked.map(c=>c.track.id)),new Set(['Treat You Better','The One That Got Away']));
 assert.deepEqual(new Set(regionalTracks(c.map(c=>c.track),input).map(t=>t.id)),new Set(ranked.map(c=>c.track.id)));
 for(let session=0;session<12;session++)assert.ok(rankMusic(c,input,{home:true,session}).every(c=>c.features.has('origin-language:en')));
 assert.equal(rankMusic(c.filter(c=>c.track.id==='unknown'),input,{home:true}).length,0,'No silent unrelated fallback');
});
test('country controls the default even with an English phone UI, and explicit language preferences override it',()=>{
 const c=candidatesFor(creators,true);
 const india=rankMusic(c,{deviceMarket:{region:'IN',language:'en'}},{home:true});assert.deepEqual(new Set(india.map(c=>c.track.id)),new Set(['hindi','ta']));
 const korea=rankMusic(c,{deviceMarket:{region:'KR',language:'en'}},{home:true});assert.deepEqual(korea.map(c=>c.track.id),['ko']);
 const explicit=rankMusic(c,{languages:['ko'],deviceMarket:{region:'CA',language:'en'}},{home:true});assert.equal(explicit[0].track.id,'ko');
 assert.equal(regionalPreference({region:'IN',language:'ta'}).languages[0],'ta');
 assert.equal(regionalPreference({region:'XX',language:'xx'}),undefined);
 assert.equal(regionalPreference({region:null,language:'ko'}).languages[0],'ko');
});
test('home and server use the same regional filtering and reject malformed region input',async()=>{
 const handler=recommendationHandler({user:async()=>({id:'u'}),limit:async()=>true,catalog:async()=>creators,profiles:async()=>[],taste:async()=>({}),policy:async()=>{throw Error('default');}});
 const req=deviceMarket=>new Request('http://test',{method:'POST',headers:{Authorization:'Bearer test'},body:JSON.stringify({surface:'home',session:0,deviceMarket})});
 const r=await handler(req({region:'KR',language:'en'}));assert.equal(r.status,200);assert.deepEqual((await r.json()).songs.map(t=>t.trackId),['ko']);
 assert.equal((await handler(req({region:'../bad'}))).status,400);
});
test('worker measures audio before upload and records short media as excluded, not a retry failure',async()=>{
 const calls=[];const source={username:'artist',lease:'a',codes:[]};
 const r=await syncCreator(source,{rpc:async(action,payload)=>{calls.push([action,payload]);return action==='ready'?[{code:'short'}]:{};},extract:async()=>({id:'short',duration:19.99,audio:'a',video:'v',artwork:'p'}),upload:async()=>assert.fail('Short media must not upload'),log:()=>{}});
 assert.equal(r.excluded,1);assert.equal(r.failed,0);assert.ok(calls.some(([a,p])=>a==='duration-excluded'&&p.duration===19.99));assert.ok(!calls.some(([a])=>a==='publish'||a==='candidate-failed'));
});
test('view counts remain independent from hidden likes and are never inferred from likes',()=>{
 const media=normalizeMedia({code:'abcde',user:{username:'artist'},has_audio:true,video_versions:[{url:'https://cdn.cdninstagram.com/video.mp4'}],like_count:3,like_and_view_counts_disabled:true,play_count:12345,video_duration:23},'artist','abcde');
 assert.equal(media.likeCount,null);assert.equal(media.viewCount,12345);assert.equal(media.duration,23);
});

test('explicit preferences and unknown regions skip unused metadata analysis during playback renders', () => {
 const track = { id: 'unfiltered', get title() { assert.fail('No regional filter needs music features'); } };
 for (const input of [{ languages: ['en'] }, { scenes: ['k-pop'] }, { deviceMarket: { region: 'XX', language: 'xx' } }]) {
  assert.deepEqual(regionalTracks([track], input), [track]);
 }
});
