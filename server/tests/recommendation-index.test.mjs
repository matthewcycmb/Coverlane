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

test('catalog work yields to pending input timers even when idle callbacks are back-to-back', async () => {
 const previous = globalThis.requestIdleCallback;
 globalThis.requestIdleCallback = work => queueMicrotask(() => work({ didTimeout: false, timeRemaining: () => 50 }));
 try {
  const index = new RecommendationIndex(creators);
  let complete;
  const done = new Promise(resolve => { complete = resolve; });
  const stop = index.subscribe(() => complete());
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(index.getSnapshot().songs.length, 0, 'Input must get a turn before full-catalog processing completes');
  await done;
  assert.equal(index.getSnapshot().songs.length, 270);
  stop();
 } finally {
  if (previous) globalThis.requestIdleCallback = previous;
  else delete globalThis.requestIdleCallback;
 }
});

test('obsolete catalog jobs stop when their last screen unsubscribes', () => {
 const tasks = [];
 const index = new RecommendationIndex(creators, task => tasks.push(task));
 const unsubscribe = index.subscribe(() => assert.fail('An abandoned catalog must not publish'));
 tasks.shift()();
 unsubscribe();
 while (tasks.length) tasks.shift()();
 assert.equal(index.getSnapshot().songs.length, 0);
 let delivered = 0;
 const stop = index.subscribe(() => delivered++);
 while (tasks.length) tasks.shift()();
 assert.equal(index.getSnapshot().songs.length, 270);
 assert.equal(delivered, 1);
 stop();
});
