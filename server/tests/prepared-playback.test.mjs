import test from 'node:test';import assert from 'node:assert/strict';
import {createHandler} from '../../supabase/functions/songify/handler.mjs';
const track=(id,likeCount=2000)=>({id,audio:`${id}.m4a`,duration:30,likeCount,publication:{status:'published'}});
test('catalog prepares short-lived audio URLs only for eligible top tracks and invalidates removed creators',async()=>{
 let profiles=[{username:'artist',tracks:Array.from({length:25},(_,i)=>track(String(i),2000+i))},{username:'hidden',reviewOnly:true,tracks:[track('secret',1e6)]}];
 profiles[0].tracks.push({...track('private',1e7),publication:{status:'hidden'}},{...track('short',1e8),duration:10});
 const calls=[];const handler=createHandler({rpc:async()=>profiles,storage:{signMany:async files=>{calls.push(files);return Object.fromEntries(files.map(f=>[f,`https://cdn.test/${f}`]))}}});
 const url='https://app.test/api/library';const first=await(await handler(new Request(url))).json();
 assert.equal(Object.keys(first.playback.urls).length,15);assert.ok(first.playback.expiresAt<=Date.now()+300000);
 assert.ok(first.playback.urls['24.m4a']);assert.ok(!first.playback.urls['9.m4a']);assert.ok(!first.playback.urls['private.m4a']);assert.ok(!first.playback.urls['short.m4a']);assert.ok(!first.playback.urls['secret.m4a']);
 profiles=[];assert.deepEqual((await(await handler(new Request(url))).json()).playback.urls,{});
});
test('opening a playlist prepares all its eligible songs without exposing hidden or removed artists',async()=>{
 let profiles=[{username:'artist',tracks:Array.from({length:42},(_,i)=>track(String(i)))}];
 profiles[0].tracks.push({...track('hidden'),publication:{status:'hidden'}});
 const handler=createHandler({rpc:async()=>profiles,storage:{signMany:async files=>Object.fromEntries(files.map(f=>[f,`https://cdn.test/${f}`]))}});
 const get=()=>handler(new Request('https://app.test/api/playback/artist'));
 const first=await(await get()).json();assert.equal(Object.keys(first.urls).length,42);assert.ok(!first.urls['hidden.m4a']);
 profiles[0].reviewOnly=true;assert.equal((await get()).status,404);
 profiles=[];assert.equal((await get()).status,404);
});
