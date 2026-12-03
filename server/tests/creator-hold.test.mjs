import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCreatorHold } from '../../src/lib/creator-hold.ts';
const points=[{identifier:1,pageX:20,pageY:20},{identifier:2,pageX:80,pageY:20}];
function fixture(){let now=0,fired=0,id=0;const timers=new Map();const hold=createCreatorHold(()=>fired++,(cb,ms)=>{timers.set(++id,{cb,at:now+ms});return id},key=>timers.delete(key));return{hold,fired:()=>fired,advance:ms=>{now+=ms;for(const[k,t]of timers)if(t.at<=now){timers.delete(k);t.cb()}}}}
test('requires exactly two fingers held for three full seconds; fires once',()=>{const f=fixture();f.hold.begin(points);f.advance(2999);assert.equal(f.fired(),0);f.advance(1);assert.equal(f.fired(),1);f.hold.update(points);f.advance(4000);assert.equal(f.fired(),1)});
test('movement, third finger, release, and interruption cancel the hold',()=>{for(const change of [()=>[{...points[0],pageX:100},points[1]],()=>[...points,{identifier:3,pageX:120,pageY:20}],()=>[points[0]],()=>[]]){const f=fixture();f.hold.begin(points);f.advance(2000);f.hold.update(change());f.advance(2000);assert.equal(f.fired(),0)}const f=fixture();f.hold.begin(points);f.hold.cancel();f.advance(4000);assert.equal(f.fired(),0)});
test('ordinary single finger presses never unlock; a new two-finger hold can retry',()=>{const f=fixture();f.hold.begin([points[0]]);f.advance(4000);assert.equal(f.fired(),0);f.hold.reset();f.hold.begin(points);f.advance(3000);assert.equal(f.fired(),1)});
