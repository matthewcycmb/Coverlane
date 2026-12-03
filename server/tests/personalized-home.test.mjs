import test from 'node:test';
import assert from 'node:assert/strict';
import { personalizedHome } from '../../src/lib/personalized-home.ts';
import { validCoverArt, photoBytes } from '../../src/lib/playlist-cover.ts';
const artist=(username,theme)=>({username,name:username,avatar:null,tracks:Array.from({length:20},(_,i)=>({id:String(i),title:`${theme} ${i}`,caption:theme,duration:30,likeCount:1000+i,audio:`${i}.m4a`,artwork:`${i}.jpg`}))});
const creators=[artist('guitar-a','acoustic guitar'),artist('guitar-b','acoustic guitar'),artist('dj-a','house remix mashup'),artist('rock-a','rock guitar')];
test('personalized Home uses selected artists and selected themes without expanding the top-15 pool',()=>{
 const feed=personalizedHome(creators,{artists:['guitar-a','guitar-b'],sounds:['guitar','mashup']},3);
 assert.deepEqual(feed.artists.map(a=>a.username),['guitar-a','guitar-b']);
 assert.deepEqual(feed.mixes.map(m=>m.key),['artist:guitar-a','artist:guitar-b']);
 assert.ok(feed.covers.find(m=>m.key==='style:guitar').tracks.every(t=>t.creatorUsername!=='dj-a'));
 assert.ok(feed.covers.find(m=>m.key==='style:mashup').tracks.every(t=>t.creatorUsername==='dj-a'));
 assert.ok([...feed.firstListen,...feed.mixes.flatMap(m=>m.tracks),...feed.covers.flatMap(m=>m.tracks)].every(t=>Number(t.id)>=5));
 assert.equal(feed.mixes[0].tracks.length,15);
});
test('legacy preference IDs survive, removed artists are omitted, sessions refresh songs and keep tabs stable',()=>{
 const prefs={artists:['removed','guitar-b'],sounds:['electric','remixes']};
 const one=personalizedHome(creators,prefs,1),two=personalizedHome(creators,prefs,2);
 assert.deepEqual(one.artists.map(a=>a.username),['guitar-b']);
 assert.deepEqual(one.covers.map(m=>m.key),['style:guitar','style:remix']);
 assert.notEqual(one.mixes[0].tracks[0].id,two.mixes[0].tracks[0].id);
 assert.deepEqual(one,personalizedHome(creators,prefs,1));
});
test('no unknown theme is mislabeled or padded and accounts without selections can discover music',()=>{
 assert.equal(personalizedHome(creators,{sounds:['piano']}).covers.length,0);
 assert.ok(personalizedHome(creators,{}).firstListen.length);
 assert.equal(personalizedHome(creators,{liked:[{username:'dj-a',trackId:'19'}]}).artists[0].username,'dj-a');
});
test('custom cover data is bounded and rejects invalid colors, symbols and oversized uploads',()=>{
 assert.ok(validCoverArt({color:'#34547b',symbol:'heart',title:'My songs'}));
 for(const art of [null,{color:'url(x)',symbol:'heart',title:'a'},{color:'#34547b',symbol:'<script>',title:'a'},{color:'#34547b',symbol:'heart',title:'a'.repeat(61)}]) assert.equal(validCoverArt(art),false);
 assert.deepEqual([...new Uint8Array(photoBytes('aGk='))],[104,105]);
 assert.throws(()=>photoBytes('a'.repeat(2796205)));
});
