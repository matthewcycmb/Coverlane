import test from 'node:test';
import assert from 'node:assert/strict';
import { RecommendationIndex, recommendationIndex } from '../../src/lib/recommendation-index.ts';
import { buildRecommendationCatalog, recommendPlaylistTracks } from '../../src/lib/playlist-recommendations.ts';
const creators=Array.from({length:3},(_,a)=>({username:`artist${a}`,name:`Artist ${a}`,biography:'Guitar covers and remixes',tracks:Array.from({length:90},(_,i)=>({id:`song${i}`,title:`Acoustic song ${i}`,caption:'#acoustic #guitar',audio:`a${i}.m4a`,likeCount:1000+i,duration:30}))}));
test('playlist mount gets an immediate snapshot while indexing yields between bounded chunks',()=>{
 const tasks=[];const index=new RecommendationIndex(creators,task=>tasks.push(task));let notifications=0;const stop=index.subscribe(()=>notifications++);
 assert.equal(index.getSnapshot().songs.length,0);assert.equal(notifications,0);assert.equal(tasks.length,1);
 tasks.shift()();assert.ok(tasks.length>0,'A large catalog must yield instead of blocking one task');assert.equal(index.getSnapshot().songs.length,0);
 while(tasks.length)tasks.shift()();
 assert.equal(index.getSnapshot().songs.length,270);assert.equal(notifications,1);const old=index.getSnapshot();index.start();assert.equal(index.getSnapshot(),old);assert.equal(tasks.length,0);stop();
 const expected=buildRecommendationCatalog(creators);assert.deepEqual([...old.frequencies],[...expected.frequencies]);
 assert.deepEqual(recommendPlaylistTracks(old,{name:'guitar',tracks:[],limit:8}),recommendPlaylistTracks(expected,{name:'guitar',tracks:[],limit:8}));
});
test('opening another playlist shares the index; a changed catalog cannot serve removed tracks',()=>{
 assert.equal(recommendationIndex(creators),recommendationIndex(creators));
 assert.notEqual(recommendationIndex(creators),recommendationIndex(creators.slice(1)));
 const tasks=[];const updated=new RecommendationIndex(creators.slice(1),t=>tasks.push(t));updated.start();while(tasks.length)tasks.shift()();
 assert.ok(updated.getSnapshot().songs.every(s=>s.artist.username!=='artist0'));
});
