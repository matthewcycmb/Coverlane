import test from 'node:test';
import assert from 'node:assert/strict';
import { onboardingRecommendations } from '../../src/lib/onboarding-recommendations.ts';
const song = (id, likes, caption='acoustic guitar') => ({id,title:id,caption,audio:`${id}.m4a`,duration:30,likeCount:likes});
const artists = [
 { username:'a', name:'A', tracks:[song('a1',10000),song('a2',20000),song('a3',30000),song('a4',90000,'rock guitar')] },
 { username:'b', name:'B', tracks:[song('b1',1000),song('b2',2000),song('b3',3000),song('b4',4000)] },
 { username:'unselected', name:'Other', tracks:[song('other',900000)] }
];
test('onboarding uses up to three most popular matching songs per chosen artist, interleaved',()=>{
 const result=onboardingRecommendations(artists,{artists:['b','a','a','removed'],sounds:['acoustic']});
 assert.deepEqual(result.map(t=>t.id),['b4','a3','b3','a2','b2','a1']);
 assert.deepEqual(result.map(t=>t.creatorUsername),['b','a','b','a','b','a']);
});
test('few style matches retain the selected artist and fill only to three with their popular tracks',()=>{
 assert.deepEqual(onboardingRecommendations(artists,{artists:['a'],sounds:['rock']}).map(t=>t.id),['a4','a3','a2']);
 assert.deepEqual(onboardingRecommendations(artists,{artists:['a'],sounds:[]}).map(t=>t.id),['a4','a3','a2']);
});
test('missing artists, duplicate songs and ineligible media never become generic recommendations',()=>{
 const chosen={username:'one',tracks:[song('short',90000),song('ok',2000),song('ok',2000),{...song('hidden',3000),publication:{status:'hidden'}}]};
 chosen.tracks[0].duration=19;
 assert.deepEqual(onboardingRecommendations([chosen,...artists],{artists:['one'],sounds:['remixes']}).map(t=>t.id),['ok']);
 assert.deepEqual(onboardingRecommendations(artists,{artists:['removed'],sounds:['guitar']}),[]);
});
test('all selected artists are represented, even beyond the previous forty-song cutoff',()=>{
 const many=Array.from({length:16},(_,i)=>({username:`artist${i}`,tracks:[song(`t${i}a`,3000),song(`t${i}b`,2000),song(`t${i}c`,1000)]}));
 assert.equal(onboardingRecommendations(many,{artists:many.map(a=>a.username),sounds:['electric']}).length,48);
});
