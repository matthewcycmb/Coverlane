import test from 'node:test';
import assert from 'node:assert/strict';
import { candidatesFor, rankMusic, musicKey } from '../../supabase/functions/_shared/recommendation-engine.ts';
import { metadataProfile, musicFeatures, validMusicProfile } from '../../supabase/functions/_shared/music-profile.ts';
import { ListeningTracker } from '../../src/lib/listening-tracker.ts';
import { recommendationHandler } from '../../supabase/functions/recommendations/handler.ts';

const now = Date.now();
const track = (id, caption, likes = 5000, extra = {}) => ({ id, title: id, caption, audio: `${id}.m4a`, likeCount: likes, duration: 40, ...extra });
const artist = (username, tracks) => ({ username, tracks });
const catalog = candidatesFor([
  artist('hindi_a', [track('h1', '#hindicover acoustic guitar', 50000), track('h2', '#hindicover acoustic guitar', 2000)]),
  artist('hindi_b', [track('h3', '#hindicover acoustic guitar', 30000)]),
  artist('korean', [track('k1', '#koreancover #kpop piano', 2000000)]),
  artist('remix', [track('r1', 'EDM DJ remix', 900000)]),
]);
test('language-relevant high-like songs win over unrelated viral songs', () => {
  const result = rankMusic(catalog, { languages: ['hi'], sounds: ['acoustic'] }, { now, session: 1 });
  assert.equal(result[0].track.id, 'h1');
  assert.ok(result.slice(0, 3).every(t => t.features.has('origin-language:hi')));
  assert.equal(result.length, catalog.length, 'Sparse language catalogs still offer discovery after preferred songs');
  assert.ok(result.findIndex(t => t.track.id === 'h2') > result.findIndex(t => t.track.id === 'h1'));
});
test('language labels never come from a name, caption script, or instrumental K-pop origin', () => {
  const p = metadataProfile({ title: 'Dynamite fingerstyle K-pop', caption: '한국 기타 🇰🇷' });
  assert.ok(p.tags.some(t => t.key === 'scene:k-pop'));
  assert.ok(!p.tags.some(t => t.key.startsWith('language:')));
  assert.equal(metadataProfile({ title: 'A cover', caption: 'தமிழ் 한국' }).tags.filter(t => t.key.includes('language:')).length, 0);
});
test('reviewed labels override automatic families, malformed embeddings are rejected', () => {
  const f = musicFeatures(track('x', 'rock guitar', 4000, { music: { version: 'manual-v1', tags: [{ key: 'genre:jazz', source: 'reviewed', confidence: 1 }] } }));
  assert.ok(f.has('genre:jazz')); assert.ok(!f.has('genre:rock'));
  assert.equal(validMusicProfile({ version: 'v', tags: [], embedding: { model: 'a' } }), false);
});
test('home retains exact 1000-like boundary and only top fifteen; full suggestions retain other eligible songs', () => {
  const creators = [artist('a', Array.from({ length: 25 }, (_, i) => track(`s${i}`, 'guitar', 999 + i)))];
  assert.equal(candidatesFor(creators, true).length, 15);
  assert.equal(candidatesFor(creators).length, 24);
  assert.ok(candidatesFor(creators, true).every(c => c.track.likeCount >= 1009));
});
test('history learns qualified listening, suppresses repeats and intentional skips, and honors opt-out', () => {
  const event = { id: 'aaaaaaaaaaaaaaaa', username: 'korean', trackId: 'k1', at: now - 86400000, heardMs: 38000, durationMs: 40000, coverage: .95, reason: 'complete', manual: true, context: 'discovery:mix' };
  assert.equal(rankMusic(catalog, { events: [event] }, { now })[0].track.id, 'k1');
  const skip = { ...event, at: now, reason: 'skip', heardMs: 3000, coverage: .075 };
  assert.notEqual(rankMusic(catalog, { events: [skip] }, { now })[0].track.id, 'k1');
  assert.deepEqual(rankMusic(catalog, { events: [skip], learning: false }, { now }), rankMusic(catalog, {}, { now }));
});
test('playlist seeds preserve theme, remove existing and hidden songs, and diversify creators', () => {
  const result = rankMusic(catalog, { languages: ['ko'], hidden: ['hindi_a/h2'] }, { seeds: [{ username: 'hindi_a', trackId: 'h1' }], now });
  assert.deepEqual(result.map(c => c.key), ['hindi_b/h3']);
});
test('rankings are deterministic within a visit, refresh exploration and never mutate the catalog', () => {
  const many = candidatesFor(Array.from({ length: 5 }, (_, a) => artist(`a${a}`, Array.from({ length: 15 }, (_, n) => track(`s${n}`, 'acoustic guitar', 5000)))));
  const before = structuredClone(many);
  const a = rankMusic(many, { sounds: ['guitar'] }, { session: 1, now, limit: 20 });
  assert.deepEqual(a, rankMusic(many, { sounds: ['guitar'] }, { session: 1, now, limit: 20 }));
  assert.notDeepEqual(a.map(c => c.key), rankMusic(many, { sounds: ['guitar'] }, { session: 2, now, limit: 20 }).map(c => c.key));
  assert.equal(new Set(a.slice(0, 5).map(c => c.username)).size, 5);
  assert.deepEqual(many, before);
});
function tracker() {
  let time = now, n = 0; const emitted = [];
  const t = new ListeningTracker(e => emitted.push(e), () => `00000000-0000-4000-8000-${String(++n).padStart(12,'0')}`, () => time);
  const sample = (position, overrides = {}) => t.sample({ key: { username: 'a', trackId: 'song' }, position, duration: 40, playing: true, loaded: true, buffering: false, context: 'test', ...overrides });
  return { t, sample, emitted, tick: ms => { time += ms; } };
}
test('play taps/buffering/seeks/muted playback never manufacture listening or completion', () => {
  const { t, sample, emitted, tick } = tracker(); t.select();
  sample(0, { buffering: true }); tick(10000); sample(0, { buffering: true }); t.finish('skip'); assert.equal(emitted.length, 0);
  sample(0); tick(1000); sample(1); t.seek(); sample(38); tick(1000); sample(39, { finished: true });
  assert.ok(emitted.every(e => e.coverage < .1 && e.reason !== 'complete'));
  const muted = tracker(); muted.sample(0, { muted: true }); muted.tick(20000); muted.sample(20, { muted: true }); muted.t.finish(); assert.equal(muted.emitted.length, 0);
});
test('audible progress records completion, manual skips and separate automatic loop sessions', () => {
  const { t, sample, emitted, tick } = tracker(); t.select(); sample(0);
  for (let second = 1; second <= 39; second++) { tick(1000); sample(second); }
  tick(1000); sample(0); tick(1000); sample(1); tick(1000); sample(2); t.finish('stop');
  const completed = emitted.find(e => e.reason === 'complete'); assert.ok(completed.coverage > .9); assert.ok(completed.manual);
  assert.notEqual(emitted.at(-1).id, completed.id); assert.equal(emitted.at(-1).manual, false);
  const skip = tracker(); skip.t.select(); skip.sample(0); for(let i=1;i<=4;i++) {skip.tick(1000);skip.sample(i);} skip.t.select();
  assert.equal(skip.emitted.at(-1).reason, 'skip'); assert.equal(skip.emitted.at(-1).heardMs, 4000);
});
test('recommendation endpoint authenticates and binds taste to authenticated identity', async () => {
  let called;
  const handler = recommendationHandler({ user: async token => token === 'ok' ? { id: 'owner' } : null, limit: async () => true, catalog: async () => [artist('a', [track('a', 'guitar')])], profiles: async () => [], policy: async () => {throw Error('offline');}, taste: async uid => {called=uid; return {};} });
  const request = token => new Request('http://test', {method:'POST',headers: token ? {Authorization:`Bearer ${token}`} : {},body:JSON.stringify({surface:'home',session:1,userId:'someone-else'})});
  assert.equal((await handler(request())).status, 401);
  const response = await handler(request('ok')); assert.equal(response.status,200); assert.equal(called,'owner');
  assert.deepEqual((await response.json()).songs.map(musicKey), ['a/a']);
});

test('buffering failures are not counted as taste dislikes', () => {
  const h=tracker();h.t.select();h.sample(0);for(let i=1;i<=4;i++){h.tick(1000);h.sample(i);}
  h.sample(4,{buffering:true});h.t.select();assert.equal(h.emitted.at(-1).reason,'stop');
});
test('songs outside the home top fifteen can teach taste without becoming home candidates', () => {
  const full=candidatesFor([artist('seed',[track('saved','piano jazz',1100)]),artist('jazz',[track('j','piano jazz',5000)]),artist('guitar',[track('g','guitar metal',5000)])]);
  const pool=full.filter(c=>c.username!=='seed');
  const result=rankMusic(pool,{liked:[{username:'seed',trackId:'saved'}]},{evidence:full});
  assert.equal(result[0].username,'jazz');assert.ok(!result.some(c=>c.username==='seed'));
});
test('malformed analysis and request bodies are rejected safely', async () => {
  assert.equal(validMusicProfile({version:'v',tags:[null]}),false);
  const handler=recommendationHandler({user:async()=>({id:'u'}),limit:async()=>true});
  const r=await handler(new Request('http://test',{method:'POST',headers:{Authorization:'Bearer x'},body:'null'}));assert.equal(r.status,400);
});
test('unvalidated audio embeddings cannot change production rankings', () => {
  const creators=[artist('a',[track('one','guitar',10000,{music:{version:'v',tags:[],embedding:{model:'a',values:[1,...Array(511).fill(0)]}}}),track('two','piano',5000,{music:{version:'v',tags:[],embedding:{model:'a',values:[1,...Array(511).fill(0)]}}})])];
  const c=candidatesFor(creators),i={liked:[{username:'a',trackId:'one'}]};
  const withAudio=rankMusic(c,i).map(s=>s.key);const clean=c.map(s=>({...s,track:{...s.track,music:undefined}}));assert.deepEqual(withAudio,rankMusic(clean,i).map(s=>s.key));
});

test('an in-flight history flush stays bound to its original account token', async () => {
  const {tasteTransport}=await import('../../src/lib/taste-transport.ts');
  let active='account-a';const tokens=[];
  const send=async (_url,options)=>{tokens.push(options.headers.Authorization);active='account-b';return new Response('null');};
  const rpc=tasteTransport('https://test','public-key',active,send);
  await rpc('cl_taste_update',{details:{learning:true}});await rpc('cl_record_listens',{events:[]});
  assert.equal(active,'account-b');assert.deepEqual(tokens,['Bearer account-a','Bearer account-a']);
});

test('artist onboarding choices seed recording styles without requiring a language selection', () => {
  const list=candidatesFor([artist('chosen',[track('c','piano jazz',5000)]),artist('related',[track('r','piano jazz',10000)]),artist('viral',[track('v','EDM remix',2000000)])]);
  const ranked=rankMusic(list,{artists:['chosen']});assert.ok(ranked.every(c=>c.features.has('genre:jazz')));assert.ok(ranked.some(c=>c.username==='related'));
});
