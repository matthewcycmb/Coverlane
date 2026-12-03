import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import vm from 'node:vm';import ts from 'typescript';
function harness(saved){
 const state=[],effects=[];let cursor=0,listener,resolveCache,resolveSession,resolveProgress;
 const secure=new Promise(r=>resolveCache=r),session=new Promise(r=>resolveSession=r),progress=new Promise(r=>resolveProgress=r);
 const values=new Map();if(saved)values.set('coverlane.onboarding.u1',JSON.stringify(saved));
 const react={createContext:()=>({Provider:'provider'}),useContext(){},useCallback:fn=>fn,
 useState(initial){const n=cursor++;if(!(n in state))state[n]=typeof initial==='function'?initial():initial;return[state[n],value=>{state[n]=typeof value==='function'?value(state[n]):value}]},
 useRef(initial){const n=cursor++;if(!(n in state))state[n]={current:initial};return state[n]},
 useEffect(fn,deps){const n=cursor++;if(!(n in state)||deps.some((d,i)=>d!==state[n]?.deps[i]))effects.push(()=>{state[n]?.cleanup?.();state[n]={deps,cleanup:fn()}})} };
 const modules={react,'react/jsx-runtime':{jsx:(type,props)=>({type,props})},'react-native':{Platform:{OS:'ios'},AppState:{addEventListener:()=>({remove(){}})}},'./auth-storage':{authStorage:{getItem:()=>secure}},'./storage':{localStorage:{get:key=>values.get(key),set:(key,v)=>values.set(key,v)}},'./auth-client':{supabase:{auth:{onAuthStateChange:fn=>{listener=fn;return {data:{subscription:{unsubscribe(){}}}}},getSession:()=>session,startAutoRefresh(){},stopAutoRefresh(){}},from:()=>({select:()=>({eq:()=>({maybeSingle:()=>progress})})})}}};
 const exports={};vm.runInNewContext(ts.transpileModule(fs.readFileSync('src/lib/auth.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX}}).outputText,{exports,require:name=>{assert.ok(name in modules,name);return modules[name]},Promise,JSON});
 const render=()=>{cursor=0;const p=exports.AuthProvider({children:null}).props.value;while(effects.length)effects.shift()();return p};
 return {render,cache:v=>resolveCache(v),event:(e,v)=>listener(e,v),session:v=>resolveSession({data:{session:v}}),progress:v=>resolveProgress(v)};
}
const account={user:{id:'u1'},access_token:'cached-token',refresh_token:'cached-refresh'};
const completed={step:'complete',artists:[],sounds:[],completed_at:'2026-12-01'};
const flush=()=>new Promise(r=>setImmediate(r));
test('encrypted cached account and onboarding open without waiting for token refresh or database',async()=>{const h=harness(completed);h.render();h.cache(JSON.stringify(account));await flush();let a=h.render();await flush();a=h.render();assert.equal(a.ready,true);assert.equal(a.progressLoading,false);assert.equal(a.progress.completed_at,'2026-12-01');assert.equal(a.user.id,'u1')});
test('late secure-storage read cannot restore a signed-out account',async()=>{const h=harness(completed);h.render();h.event('SIGNED_OUT',null);h.cache(JSON.stringify(account));await flush();const a=h.render();assert.equal(a.user,null);assert.equal(a.progress,null)});
test('stale getSession result cannot replace a newer account event',async()=>{const h=harness(completed);h.render();h.event('SIGNED_IN',{...account,user:{id:'u2'}});h.session(account);await flush();const a=h.render();assert.equal(a.user.id,'u2');assert.equal(a.progress,null)});
test('failed refresh retains completed account cache',async()=>{const h=harness(completed);h.render();h.cache(JSON.stringify(account));await flush();h.render();await flush();h.progress({error:new Error('offline')});await flush();const a=h.render();assert.equal(a.progressLoading,false);assert.equal(a.progress.completed_at,'2026-12-01');assert.equal(a.error,'')});
test('transient initial refresh failure retains the still-persisted account instead of logging out',async()=>{const h=harness(completed);h.render();h.cache(JSON.stringify(account));await flush();h.render();h.event('INITIAL_SESSION',null);await flush();const a=h.render();assert.equal(a.user.id,'u1');assert.equal(a.progress.completed_at,'2026-12-01')});
test('real sign-out wins over a pending initial-session cache read',async()=>{const h=harness(completed);h.render();h.event('INITIAL_SESSION',null);h.event('SIGNED_OUT',null);h.cache(JSON.stringify(account));await flush();const a=h.render();assert.equal(a.user,null)});
