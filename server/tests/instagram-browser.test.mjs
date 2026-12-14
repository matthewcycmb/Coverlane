import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { InstagramBrowser, readBrowserConnection } from '../instagram.mjs';

async function profilePage(items) {
  return vm.runInNewContext(`(${readBrowserConnection.toString()})('collaborator', 'posts', null, null)`, {
    location: { hostname: 'www.instagram.com', pathname: '/collaborator/reels/' },
    document: { cookie: '' },
    window: { require: () => ({ params: { id: 'profile-query', name: 'ProfilePosts' }, token: '' }) },
    AbortSignal, URLSearchParams,
    fetch: async () => ({ ok: true, text: async () => JSON.stringify({ data: {
      xdt_api__v1__feed__user_timeline_graphql_connection: {
        edges: items.map(node => ({ node })), page_info: { has_next_page: false },
      },
    } }) }),
  });
}

test('collaboration-only profile resolves the requested coauthor for complete Reel discovery', async () => {
  const page = await profilePage([{ code: 'CollabReel', product_type: 'clips',
    user: { username: 'publisher', pk: '111' },
    coauthor_producers: [{ username: 'collaborator', pk: '222', full_name: 'Creator', is_private: false }],
  }]);
  assert.equal(page.userId, '222');
  assert.equal(page.name, 'Creator');
  assert.equal(page.codes[0], 'CollabReel');
  assert.equal(page.hasMore, false);
});

test('public posting account cannot bypass a private coauthor profile', async () => {
  const page = await profilePage([{ code: 'CollabReel', product_type: 'clips',
    user: { username: 'publisher', pk: '111', is_private: false },
    coauthor_producers: [{ username: 'collaborator', pk: '222', is_private: true }],
  }]);
  assert.equal(page.stop, true);
  assert.match(page.error, /Only public profiles/);
});

test('normal author identity stays intact and unrelated owners are never substituted', async () => {
  const own = await profilePage([{ user: { username: 'collaborator', pk: '222' } }]);
  assert.equal(own.userId, '222');
  const unrelated = await profilePage([{ user: { username: 'publisher', pk: '111' } }]);
  assert.equal(unrelated.userId, undefined);
});

test('an empty Posts grid still discovers and paginates Reels using the verified profile ID', async () => {
  const calls = [];
  const browser = new InstagramBrowser('empty-grid-test');
  browser.command = async () => ({});
  browser.cacheProfileMedia = async () => {};
  browser.evaluate = async (fn, username, kind, userId, cursor) => {
    if (fn.name === 'readProfilePage') return { name: 'Creator', codes: [], empty: true, profile: {} };
    calls.push({ username, kind, userId, cursor });
    if (kind === 'posts') return { codes: [], media: [], hasMore: false };
    assert.equal(userId, '222');
    return { codes: [cursor ? 'ReelSecond' : 'ReelFirst'], media: [], name: 'Creator',
      hasMore: !cursor, next: cursor ? null : 'page-two' };
  };
  const result = await browser.discover('collaborator', () => {}, { profileUserId: '222' });
  assert.equal(result.complete, true);
  assert.deepEqual(result.codes, ['ReelFirst', 'ReelSecond']);
  assert.equal(calls.filter(call => call.kind === 'reels').length, 2);
});

test('a verified profile ID does not bypass a browser access stop', async () => {
  const browser = new InstagramBrowser('access-stop-test');
  browser.command = async () => ({});
  browser.evaluate = async (fn, _username, kind) => {
    if (fn.name === 'readProfilePage') return { name: 'Creator', codes: [], empty: true };
    assert.equal(kind, 'posts');
    return { stop: true, error: 'Instagram requires an access check.' };
  };
  await assert.rejects(browser.discover('collaborator', () => {}, { profileUserId: '222' }),
    error => error.stopImport && /access check/.test(error.message));
});
