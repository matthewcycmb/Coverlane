import test from 'node:test';
import assert from 'node:assert/strict';
import { CreatorAccounts, isCreatorProfileReady } from '../../src/lib/creator-accounts.ts';

const profile = username => ({ username, name: username, tracks: [], creatorPlaylists: [] });
const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; };

test('manual status refresh reports failure, preserves the profile, and can retry successfully', async () => {
  let offline = false, revision = 0;
  const calls = [];
  const store = new CreatorAccounts(async (_uid, route) => {
    calls.push(route);
    if (offline) throw new Error('Network unavailable');
    return route === 'me' ? { isAdmin: false, creators: [{ username: 'alice', name: 'Alice' }] }
      : { profile: { ...profile('alice'), tracks: [{ id: `song-${revision}` }] }, artwork: {} };
  });
  store.setUser('owner', 'alice'); await store.refresh();
  offline = true;
  await assert.rejects(store.refresh({ throwOnError: true }), /Network unavailable/);
  assert.equal(store.getSnapshot().profile.tracks[0].id, 'song-0');
  assert.equal(store.getSnapshot().error, 'Network unavailable');
  // Automatic foreground reads remain safe to call without a catch handler.
  await assert.doesNotReject(store.refresh());
  offline = false; revision = 1;
  await store.refresh({ throwOnError: true });
  assert.deepEqual(calls.slice(-2), ['me', 'creators/alice/me']);
  assert.equal(store.getSnapshot().profile.tracks[0].id, 'song-1');
  assert.equal(store.getSnapshot().error, '');
});

test('manual refresh reports a removed grant instead of confirming a successful status update', async () => {
  const f = fixture(); await f.store.refresh(); await f.store.select('alice');
  f.revoke();
  await assert.rejects(f.store.refresh({ throwOnError: true }), /Access to this creator was removed/);
  assert.equal(f.store.getSnapshot().profile, null);
});
function fixture() {
  const calls = [], preferences = [];
  let allowed = ['alice', 'bob']; let denied = false;
  const store = new CreatorAccounts(async (uid, route, body) => {
    calls.push({ uid, route, body });
    if (route === 'me') return { isAdmin: false, creators: allowed.map(username => ({ username, name: username })) };
    if (denied) throw Object.assign(new Error('Access revoked'), { status: 403 });
    const username = route.split('/')[1];
    if (route.endsWith('/me')) return { profile: profile(username), artwork: { [`${username}.jpg`]: 'https://signed.test/image' } };
    return { ...profile(username), ...body };
  }, (uid, selected) => preferences.push({ uid, selected }));
  store.setUser('user-a');
  return { store, calls, preferences, revoke: () => { allowed = ['bob']; denied = true; } };
}
test('verified email accounts select assigned creators and scope each edit to that creator', async () => {
  const f = fixture(); await f.store.refresh();
  assert.equal(f.store.getSnapshot().access.isAdmin, false);
  assert.equal(f.store.getSnapshot().profile, null, 'Does not silently replace a listener profile');
  await f.store.select('alice'); await f.store.edit('profile', { name: 'Artist name' });
  assert.deepEqual(f.calls.at(-1), { uid: 'user-a', route: 'creators/alice/profile', body: { name: 'Artist name' } });
  assert.equal(f.store.getSnapshot().profile.name, 'Artist name');
  await f.store.select('bob'); await f.store.edit('playlists', { name: 'Set', trackIds: [] });
  assert.equal(f.calls.at(-1).route, 'creators/bob/playlists');
  await assert.rejects(f.store.select('intruder'), /do not have access/);
});
test('refresh detects revoked access; listener mode and private artwork are cleared', async () => {
  const f = fixture(); await f.store.refresh(); await f.store.select('alice');
  assert.ok(f.store.getSnapshot().artwork['alice.jpg']);
  f.revoke(); await f.store.refresh();
  assert.equal(f.store.getSnapshot().profile, null);
  assert.equal(f.store.getSnapshot().selection, null);
  assert.deepEqual(f.store.getSnapshot().artwork, {});
  await assert.rejects(f.store.edit('profile', { name: 'No' }), /Choose/);
  assert.deepEqual(f.preferences.at(-1), { uid: 'user-a', selected: null });
});
test('same-session server denial clears an open editor immediately', async () => {
  const f = fixture(); await f.store.refresh(); await f.store.select('alice'); f.revoke();
  await assert.rejects(f.store.edit('profile', { name: 'No' }), /Access revoked/);
  assert.equal(f.store.getSnapshot().profile, null);
  assert.deepEqual(f.store.getSnapshot().artwork, {});
});
test('slower creator selection cannot overwrite the more recently chosen profile', async () => {
  const alice = deferred(), bob = deferred();
  const store = new CreatorAccounts(async (_uid, route) => route === 'me' ? { isAdmin: true, creators: ['alice', 'bob'].map(username => ({ username, name: username })) } : route.includes('/alice/') ? alice.promise : bob.promise);
  store.setUser('admin'); await store.refresh();
  const first = store.select('alice'), last = store.select('bob');
  bob.resolve({ profile: profile('bob'), artwork: {} }); await last;
  alice.resolve({ profile: profile('alice'), artwork: {} }); await first;
  assert.equal(store.getSnapshot().profile.username, 'bob');
});
test('sign-out discards in-flight access, profile and edit responses', async () => {
  for (const stage of ['me', 'profile', 'edit']) {
    const pending = deferred(); let hold = false;
    const store = new CreatorAccounts(async (_uid, route, body) => {
      if (hold) return pending.promise;
      if (route === 'me') return { isAdmin: false, creators: [{ username: 'alice', name: 'Alice' }] };
      return body ? { ...profile('alice'), ...body } : { profile: profile('alice'), artwork: {} };
    });
    store.setUser('old-user');
    if (stage !== 'me') await store.refresh();
    if (stage === 'edit') await store.select('alice');
    hold = true;
    const result = stage === 'me' ? store.refresh() : stage === 'profile' ? store.select('alice') : store.edit('profile', { name: 'Old user edit' });
    store.setUser('new-user');
    pending.resolve(stage === 'me' ? { isAdmin: true, creators: [] } : stage === 'profile' ? { profile: profile('alice'), artwork: {} } : profile('alice'));
    if (stage === 'edit') await assert.rejects(result, /account changed/); else await result;
    assert.equal(store.getSnapshot().userId, 'new-user');
    assert.equal(store.getSnapshot().access.isAdmin, false);
    assert.equal(store.getSnapshot().profile, null);
    assert.deepEqual(store.getSnapshot().artwork, {});
  }
});
test('choosing listener mode cancels a pending creator and persists per user', async () => {
  const pending = deferred(), choices = [];
  const store = new CreatorAccounts(async (_uid, route) => route === 'me' ? { isAdmin: false, creators: [{ username: 'alice', name: 'Alice' }] } : pending.promise, (uid, selected) => choices.push({ uid, selected }));
  store.setUser('owner'); await store.refresh();
  const loading = store.select('alice'); await store.select(null);
  pending.resolve({ profile: profile('alice'), artwork: {} }); await loading;
  assert.equal(store.getSnapshot().profile, null);
  assert.deepEqual(choices, [{ uid: 'owner', selected: null }]);
});

test('resuming the same account does not cancel an edit or overwrite it with an older profile', async () => {
  const saving = deferred(), reading = deferred(); let reload = false;
  const store = new CreatorAccounts(async (_uid, route, body) => {
    if (route === 'me') return { isAdmin: false, creators: [{ username: 'alice', name: 'Alice' }] };
    if (body) return saving.promise;
    return reload ? reading.promise : { profile: profile('alice'), artwork: {} };
  });
  store.setUser('owner'); await store.refresh(); await store.select('alice');
  const edit = store.edit('profile', { name: 'Updated name' });
  reload = true; const refresh = store.refresh(); await Promise.resolve();
  saving.resolve({ ...profile('alice'), name: 'Updated name' }); await edit;
  reading.resolve({ profile: profile('alice'), artwork: {} }); await refresh;
  assert.equal(store.getSnapshot().profile.name, 'Updated name');
});

test('saved creator stays in restoration through both access and profile requests', async () => {
  const access = deferred(), creator = deferred(), profileRequested = deferred();
  const store = new CreatorAccounts(async (_uid, route) => {
    if (route === 'me') return access.promise;
    profileRequested.resolve(); return creator.promise;
  });
  // Before the provider's effect has restored the current user's preference.
  assert.equal(isCreatorProfileReady(store.getSnapshot(), 'owner', true), false);
  store.setUser('owner', 'alice');
  const states = [];
  store.subscribe(() => states.push(isCreatorProfileReady(store.getSnapshot(), 'owner', true)));
  const loading = store.refresh();
  assert.equal(isCreatorProfileReady(store.getSnapshot(), 'owner', true), false);
  access.resolve({ isAdmin: false, creators: [{ username: 'alice', name: 'Alice' }] });
  await profileRequested.promise;
  assert.equal(store.getSnapshot().ready, true, 'Access list has loaded');
  assert.equal(isCreatorProfileReady(store.getSnapshot(), 'owner', true), false, 'Profile has not loaded yet');
  creator.resolve({ profile: profile('alice'), artwork: {} }); await loading;
  assert.deepEqual(states, [false, true]);
  assert.equal(store.getSnapshot().profile.username, 'alice');
});

test('offline creator restore retains selection for retry instead of displaying listener mode', async () => {
  let offline = true;
  const store = new CreatorAccounts(async (_uid, route) => {
    if (offline) throw new Error('Network unavailable');
    return route === 'me' ? { isAdmin: false, creators: [{ username: 'alice', name: 'Alice' }] } : { profile: profile('alice'), artwork: {} };
  });
  store.setUser('owner', 'alice'); await store.refresh();
  assert.equal(store.getSnapshot().selection, 'alice');
  assert.equal(isCreatorProfileReady(store.getSnapshot(), 'owner', true), false);
  assert.equal(store.getSnapshot().error, 'Network unavailable');
  offline = false; await store.refresh();
  assert.equal(isCreatorProfileReady(store.getSnapshot(), 'owner', true), true);
  assert.equal(store.getSnapshot().profile.username, 'alice');
});

test('foreground refresh keeps the creator visible; explicit listener choice remains available', async () => {
  const access = deferred(); let refreshing = false;
  const store = new CreatorAccounts(async (_uid, route) => route === 'me'
    ? refreshing ? access.promise : { isAdmin: false, creators: [{ username: 'alice', name: 'Alice' }] }
    : { profile: profile('alice'), artwork: {} });
  store.setUser('owner', 'alice'); await store.refresh();
  refreshing = true; const refresh = store.refresh();
  assert.equal(isCreatorProfileReady(store.getSnapshot(), 'owner', true), true);
  assert.equal(store.getSnapshot().profile.username, 'alice');
  await store.select(null);
  assert.equal(isCreatorProfileReady(store.getSnapshot(), 'owner', false), true);
  assert.equal(store.getSnapshot().profile, null);
  access.resolve({ isAdmin: false, creators: [{ username: 'alice', name: 'Alice' }] }); await refresh;
  assert.equal(store.getSnapshot().selection, null);
  assert.equal(store.getSnapshot().profile, null);
});

test('legacy restoration and account changes cannot reveal another user’s profile', () => {
  const store = new CreatorAccounts(async () => ({}));
  store.setUser('owner');
  assert.equal(isCreatorProfileReady(store.getSnapshot(), 'owner', false), false);
  assert.equal(isCreatorProfileReady(store.getSnapshot(), 'owner', true), true);
  assert.equal(isCreatorProfileReady(store.getSnapshot(), 'other-user', true), false);
  store.setUser('other-user', 'bob');
  assert.equal(isCreatorProfileReady(store.getSnapshot(), 'other-user', true), false);
});
