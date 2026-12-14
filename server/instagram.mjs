import { setTimeout as delay } from 'node:timers/promises';
import { shortcodeToId, normalizeMedia } from './domain.mjs';

// These functions run inside the user's Instagram tab. Cookies never leave the browser.
function silenceBrowserMedia() {
  if (location.hostname !== 'www.instagram.com' || !document.documentElement) return;
  const mute = element => {
    if (element instanceof HTMLMediaElement) { element.muted = true; element.volume = 0; }
  };
  document.querySelectorAll('video,audio').forEach(mute);
  if (window.__songifyMuted) return;
  window.__songifyMuted = true;
  document.addEventListener('play', event => mute(event.target), true);
  document.addEventListener('volumechange', event => {
    if (!event.target.muted || event.target.volume) mute(event.target);
  }, true);
  new MutationObserver(() => document.querySelectorAll('video,audio').forEach(mute))
    .observe(document.documentElement, { childList: true, subtree: true });
}

function readProfilePage(username, scroll) {
  // Chrome replaces restricted responses with its own document and origin.
  // Check that document before deciding the profile has merely not loaded.
  const browserError = document.querySelector('#main-frame-error')?.innerText || (location.protocol === 'chrome-error:' ? document.body?.innerText : '') || '';
  if (/HTTP\s+ERROR\s+429|ERR_TOO_MANY_REQUESTS/i.test(browserError)) return { error: 'Instagram is limiting requests. Wait before resuming.', stop: true };
  if (/HTTP\s+ERROR\s+40[13]/i.test(browserError)) return { error: 'Instagram requires an access check in your browser before this import can continue.', stop: true };
  const expected = new RegExp(`^/${username.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/(?:reels/?)?$`);
  if (location.hostname !== 'www.instagram.com' || !expected.test(location.pathname)) {
    return { error: /accounts\/login|challenge|checkpoint/.test(location.pathname) ? 'Sign in to Instagram in the browser, then retry the import.' : 'The import tab moved away from this profile. Keep it open and retry.' };
  }
  const main = document.querySelector('main') || document.body;
  const text = main.innerText;
  if (/this account is private/i.test(text)) return { error: 'Only public profiles can be imported.' };
  if (/page isn.t available|page not found|profile isn.t available/i.test(text)) return { error: 'Instagram could not find this public profile.' };
  const codes = [...main.querySelectorAll('a[href]')].flatMap(a => {
    const match = a.getAttribute('href').match(/\/(?:reel)\/([\w-]+)\/?(?:\?|$)/);
    return match ? [match[1]] : [];
  });
  const header = document.querySelector('header');
  const lines = header?.innerText?.split('\n').filter(Boolean) ?? [];
  const avatar = [...(header?.querySelectorAll('img') ?? [])].find(img => img.alt.toLowerCase().includes(username))?.src;
  const followers = lines.find(line => /followers$/i.test(line))?.replace(/\s*followers$/i, '');
  const followingIndex = lines.findIndex(line => /following$/i.test(line) && /\d/.test(line));
  const following = lines[followingIndex]?.replace(/\s*following$/i, '');
  const bio = followingIndex >= 0 ? lines.slice(followingIndex + 1).filter(line => !/^Email\s*-|(?:https?:\/\/|[\w.-]+\.(?:com|be|net)\/)/i.test(line)).slice(0, 2).join('\n') : '';
  const link = [...(header?.querySelectorAll('a[href]') ?? [])].find(a => a.href.startsWith('https://l.instagram.com/'));
  let externalUrl = null;
  try { const candidate = new URL(link.href).searchParams.get('u'); if (candidate?.startsWith('https://')) externalUrl = candidate; } catch {}
  const end = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 80;
  if (scroll) window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' });
  const candidateName = lines.indexOf(username) >= 0 ? lines[lines.indexOf(username) + 1] : null;
  const name = candidateName && !/^[\d.,KM]+\s+(posts?|followers?|following)$/i.test(candidateName) ? candidateName : username;
  return { codes, name, avatar, profile: { biography: bio, followers, following, externalUrl }, end, empty: /no posts yet|no reels yet/i.test(text), loading: !!main.querySelector('[role="progressbar"]') };
}

async function readReelInfo(username, id) {
  if (location.hostname !== 'www.instagram.com' || !location.pathname.startsWith(`/${username}/`)) {
    return { error: 'The Instagram import tab was navigated away. Retry the import and keep the tab open.' };
  }
  const response = await fetch(`/api/v1/media/${id}/info/`, {
    headers: { 'X-IG-App-ID': '936619743392459' }, signal: AbortSignal.timeout(20000),
  });
  if ([401, 403, 429].includes(response.status)) return { error: response.status === 429 ? 'Instagram is limiting requests. Wait a few minutes, then import again to resume.' : 'Instagram needs you to sign in or complete a check in your browser.', stop: true };
  if (!response.ok) return { error: `Instagram could not retrieve this Reel (${response.status}).` };
  if (!response.headers.get('content-type')?.includes('json')) {
    const destination = new URL(response.url).pathname;
    if (response.redirected && destination === '/') return { usePage: true };
    return { error: /accounts\/login|challenge|checkpoint/.test(destination)
      ? 'Instagram needs a login or verification check in your browser.'
      : 'Instagram did not return Reel data. Wait before retrying this import.', stop: true };
  }
  const data = await response.json();
  const item = data.items?.[0];
  if (!item) return { error: 'Instagram did not return media for this Reel.' };
  // Return media fields only. Never return session information, comments, or unrelated content.
  const user = u => u && ({ username: u.username, full_name: u.full_name, is_private: u.is_private, profile_pic_url: u.profile_pic_url });
  return { item: { code: item.code, user: user(item.user), owner: user(item.owner), coauthor_producers: item.coauthor_producers?.map(user),
    play_count: item.play_count, ig_play_count: item.ig_play_count, view_count: item.view_count, video_versions: item.video_versions, video_duration: item.video_duration, has_audio: item.has_audio,
    caption: { text: item.caption?.text }, taken_at: item.taken_at,
    like_count: item.like_count, like_and_view_counts_disabled: item.like_and_view_counts_disabled } };
}

// Read only this Reel's public hydration data from its normal browser page.
// An explicit login challenge or request-limit response is never retried here.
function readReelPage(code) {
  const browserError = document.querySelector('#main-frame-error')?.innerText || (location.protocol === 'chrome-error:' ? document.body?.innerText : '') || '';
  if (/HTTP\s+ERROR\s+429|ERR_TOO_MANY_REQUESTS/i.test(browserError)) return { error: 'Instagram is limiting requests. Wait before resuming.', stop: true };
  if (/HTTP\s+ERROR\s+40[13]/i.test(browserError)) return { error: 'Instagram requires an access check in your browser before this import can continue.', stop: true };
  if (/accounts\/login|challenge|checkpoint/.test(location.pathname)) return { error: 'Complete Instagram’s login or verification check in your browser.', stop: true };
  if (location.hostname !== 'www.instagram.com' || !new RegExp(`^/reels?/${code}/?$`).test(location.pathname)) return { waiting: true };
  if (document.querySelector('input[name="username"], input[name="password"]')) return { error: 'Sign in to Instagram in your browser before resuming.', stop: true };
  let match, visited = 0;
  const walk = (value, depth = 0) => {
    if (!value || typeof value !== 'object' || match || depth > 35 || ++visited > 100000) return;
    if (value.code === code && value.video_versions?.length) { match = value; return; }
    for (const child of Object.values(value)) walk(child, depth + 1);
  };
  for (const script of document.querySelectorAll('script[type="application/json"]')) {
    try { walk(JSON.parse(script.textContent)); } catch {}
    if (match) break;
  }
  if (!match) {
    const text = document.querySelector('main')?.innerText || '';
    if (/try again later|too many requests/i.test(text)) return { error: 'Instagram is limiting requests. Wait before resuming.', stop: true };
    if (/page isn.t available|page not found|content isn.t available/i.test(text)) return { error: 'This Reel is no longer available.' };
    return { waiting: true };
  }
  const user = u => u && ({ username: u.username, full_name: u.full_name, is_private: u.is_private, profile_pic_url: u.profile_pic_url });
  return { item: { code: match.code, user: user(match.user), owner: user(match.owner), coauthor_producers: match.coauthor_producers?.map(user),
    play_count: match.play_count, ig_play_count: match.ig_play_count, view_count: match.view_count, video_versions: match.video_versions, video_duration: match.video_duration, has_audio: match.has_audio,
    caption: { text: match.caption?.text }, taken_at: match.taken_at,
    like_count: match.like_count, like_and_view_counts_disabled: match.like_and_view_counts_disabled } };
}

export async function readBrowserConnection(username, kind, userId, cursor) {
  if (location.hostname !== 'www.instagram.com' || !location.pathname.startsWith(`/${username}/`)) return { error: 'The browser moved away from this profile.' };
  try {
    let parameters, variables;
    if (kind === 'reels') {
      const entry = window.require('PolarisProfileReelsTabRoot.entrypoint');
      const root = entry.getPreloadProps({ routeProps: { id: userId, username } });
      const content = root.entryPoints.contentEntryPoint;
      const config = content.entryPoint.getPreloadProps(content.entryPointParams).queries.contentQuery;
      parameters = config.parameters.params;
      variables = { ...config.variables, data: { ...config.variables.data, page_size: 24 }, first: 24, after: cursor };
    } else {
      parameters = window.require('PolarisProfilePostsQuery$Parameters').params;
      variables = { username, data: { count: 24 }, first: 24, after: cursor };
    }
    for (const [key, provider] of Object.entries(parameters.providedVariables || {})) variables[key] = provider.get();
    const csrf = document.cookie.split('; ').find(cookie => cookie.startsWith('csrftoken='))?.split('=')[1] || '';
    const response = await fetch('/api/graphql', {
      method: 'POST', signal: AbortSignal.timeout(20000),
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'X-CSRFToken': csrf, 'X-IG-App-ID': '936619743392459' },
      body: new URLSearchParams({ doc_id: parameters.id, variables: JSON.stringify(variables), fb_api_req_friendly_name: parameters.name,
        fb_dtsg: window.require('DTSGInitialData').token, lsd: window.require('LSD').token }),
    });
    if (!response.ok) return { error: `Instagram could not list Reels (${response.status}).`, stop: [401, 403, 429].includes(response.status) };
    const payload = JSON.parse((await response.text()).replace(/^for \(;;\);/, ''));
    const root = kind === 'reels' ? payload.data?.fetch__XDTUserDict : payload.data?.xdt_api__v1__feed__user_timeline_graphql_connection;
    function findConnection(value, depth = 0) {
      if (!value || typeof value !== 'object' || depth > 5) return null;
      if (Array.isArray(value.edges) && value.page_info) return value;
      for (const [key, child] of Object.entries(value)) {
        if (/viewer|comment|suggest|liker/i.test(key)) continue;
        const found = findConnection(child, depth + 1);
        if (found) return found;
      }
      return null;
    }
    const connection = findConnection(root);
    if (!connection) return { error: 'Instagram’s profile query did not return a Reel list.', fields: root ? Object.keys(root) : [] };
    const items = connection.edges.map(edge => edge.node?.media || edge.node).filter(Boolean);
    // A profile may consist entirely of collaboration posts. Resolve the
    // requested creator's ID from its coauthor record, not the posting account.
    const own = items.flatMap(item => [item.user, item.owner, ...(item.coauthor_producers || [])])
      .find(user => user?.username?.toLowerCase() === username);
    if (root?.is_private || own?.is_private) return { error: 'Only public profiles can be imported.', stop: true };
    const user = u => u && ({ username: u.username, full_name: u.full_name, is_private: u.is_private, profile_pic_url: u.profile_pic_url });
    return { codes: items.filter(item => item.code && (kind === 'reels' || item.product_type === 'clips')).map(item => item.code),
      media: items.filter(item => item.code && item.video_versions?.length && (kind === 'reels' || item.product_type === 'clips')).map(item => ({
        code: item.code, user: user(item.user), owner: user(item.owner), coauthor_producers: item.coauthor_producers?.map(user),
        play_count: item.play_count, ig_play_count: item.ig_play_count, view_count: item.view_count, video_versions: item.video_versions, video_duration: item.video_duration, has_audio: item.has_audio,
        caption: { text: item.caption?.text }, taken_at: item.taken_at,
        like_count: item.like_count, like_and_view_counts_disabled: item.like_and_view_counts_disabled,
      })),
      viewCounts: Object.fromEntries(items.filter(item => item.code).map(item => { const count = item.play_count ?? item.ig_play_count ?? item.view_count; return [item.code, Number.isSafeInteger(count) && count >= 0 ? count : null]; })),
      likeCounts: Object.fromEntries(items.filter(item => item.code && ('like_count' in item || item.edge_media_preview_like || item.like_and_view_counts_disabled)).map(item => {
        const count = item.like_count ?? item.edge_media_preview_like?.count;
        return [item.code, !item.like_and_view_counts_disabled && Number.isSafeInteger(count) && count >= 0 ? count : null];
      })),
      artwork: Object.fromEntries(items.filter(item => item.code && item.image_versions2?.candidates?.[0]?.url).map(item => [item.code, item.image_versions2.candidates[0].url])),
      next: connection.page_info.has_next_page ? connection.page_info.end_cursor : null,
      hasMore: !!connection.page_info.has_next_page, userId: own?.pk || own?.id || root?.id,
      name: own?.full_name || root?.full_name, avatar: own?.profile_pic_url || root?.profile_pic_url };
  } catch { return { error: 'Instagram’s web query changed or could not be loaded.' }; }
}

export class InstagramBrowser {
  constructor(session, { bridgeUrl = process.env.WEBBRIDGE_URL || 'http://127.0.0.1:10086', signal } = {}) {
    this.session = session;
    this.url = bridgeUrl;
    this.signal = signal;
    this.mediaPages = process.env.SONGIFY_REEL_SOURCE === 'page';
    this.discoveredMedia = new Map();
  }
  async command(action, args = {}, cleanup = false) {
    let response;
    try {
      response = await fetch(`${this.url}/command`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, args, session: this.session }),
        signal: cleanup ? AbortSignal.timeout(8000) : AbortSignal.any([AbortSignal.timeout(35000), ...(this.signal ? [this.signal] : [])]),
      });
    } catch (error) {
      if (this.signal?.aborted && !cleanup) throw this.signal.reason;
      throw new Error('Cannot reach the browser bridge. Start Kimi WebBridge and connect its Chrome extension, then retry.', { cause: error });
    }
    const result = await response.json();
    if (!result.ok) throw new Error(result.error?.message || 'The browser could not complete this request.');
    return result.data;
  }
  async evaluate(fn, ...args) {
    const data = await this.command('evaluate', { code: `(() => { (${silenceBrowserMedia.toString()})(); return (${fn.toString()})(${args.map(arg => JSON.stringify(arg)).join(',')}); })()` });
    return data.value;
  }
  async cacheProfileMedia(username, firstPage, userId, codes, { savedCodes = [], likeCounts = {}, minimumLikes = 0, maxPages = 250 } = {}) {
    const saved = new Set(savedCodes);
    const needed = new Set(codes.filter(code => !saved.has(code) && !this.discoveredMedia.has(`${username}:${code}`) && (!Object.hasOwn(likeCounts, code)
      || Number.isSafeInteger(likeCounts[code]) && likeCounts[code] >= minimumLikes)));
    let page = firstPage;
    const cursors = new Set();
    // Reuse media already returned by Instagram's own profile query. Reels
    // hidden from the profile grid retain the individual-page fallback.
    for (let batch = 0; batch < maxPages && page; batch++) {
      if (page.stop) throw Object.assign(new Error(page.error), { stopImport: true });
      for (const item of page.media || []) {
        if (!needed.has(item.code)) continue;
        try {
          const media = normalizeMedia(item, username, item.code);
          this.discoveredMedia.set(`${username}:${item.code}`, media);
          needed.delete(item.code);
        } catch { /* Incomplete listing data must be checked on the Reel page. */ }
      }
      if (!needed.size || batch + 1 >= maxPages || !page.hasMore || !page.next || cursors.has(page.next)) return;
      cursors.add(page.next);
      await delay(850, undefined, { signal: this.signal });
      page = await this.evaluate(readBrowserConnection, username, 'posts', String(userId), page.next);
    }
  }
  async discover(username, onProgress, { incremental = false, savedCodes = [], minimumLikes = 0, profileUserId } = {}) {
    if (profileUserId !== undefined && !/^[1-9]\d*$/.test(String(profileUserId))) throw new Error('Invalid verified Instagram profile ID.');
    // Loading the Reels route initializes its Relay query and includes Reels the
    // creator removed from the profile grid. The grid remains a partial fallback.
    await this.command('navigate', { url: `https://www.instagram.com/${username}/reels/`, newTab: true, group_title: `Coverlane · @${username}` });
    const found = new Set();
    const artwork = {};
    const likeCounts = {};
    const viewCounts = {};
    let idle = 0;
    let profile;
    let lastError;
    let profileFallback = false;
    // Wait for navigation/hydration before reading the profile. The bridge can return early.
    for (let attempt = 0; attempt < 12; attempt++) {
      await delay(750, undefined, { signal: this.signal });
      const page = await this.evaluate(readProfilePage, username, false);
      if (page?.stop) throw Object.assign(new Error(page.error), { stopImport: true });
      if (page?.error) { lastError = page.error; continue; }
      profile = page;
      if (page?.codes?.length || page?.empty) break;
    }
    if (profile) {
      // Use Instagram's own query definitions from the loaded page, including its
      // current query IDs. Requests and session credentials stay in the browser.
      const posts = await this.evaluate(readBrowserConnection, username, 'posts', null, null);
      if (posts?.stop) throw Object.assign(new Error(posts.error), { stopImport: true });
      // A creator can hide every Reel from their Posts grid. Such an empty
      // connection has no author record, so reuse the public profile lookup ID.
      const userId = posts?.userId || profileUserId;
      if (userId) {
        const finish = async result => {
          onProgress(found.size);
          await this.cacheProfileMedia(username, posts, userId, [...found], { savedCodes, likeCounts, minimumLikes, maxPages: incremental ? 2 : 250 });
          for (const [code, viewCount] of Object.entries(viewCounts)) { const media = this.discoveredMedia.get(`${username}:${code}`); if (media) media.viewCount = viewCount; }
          return result;
        };
        let page = await this.evaluate(readBrowserConnection, username, 'reels', String(userId), null);
        if (page?.stop) throw Object.assign(new Error(page.error), { stopImport: true });
        const kind = page?.codes ? 'reels' : 'posts';
        if (kind === 'posts') page = posts;
        const cursors = new Set();
        for (let batch = 0; batch < 250 && page?.codes; batch++) {
          for (const code of page.codes) found.add(code);
          Object.assign(artwork, page.artwork || {});
          Object.assign(likeCounts, page.likeCounts || {});
          Object.assign(viewCounts, page.viewCounts || {});
          // The Reels connection can already include usable media, including
          // videos hidden from the profile grid. Validate and reuse that data
          // before falling back to extra grid or individual-Reel requests.
          await this.cacheProfileMedia(username, page, userId, page.codes,
            { savedCodes, likeCounts, minimumLikes, maxPages: 1 });
          onProgress(found.size);
          if (incremental && batch >= 1) return finish({ codes: [...found], artwork, likeCounts, viewCounts, name: page.name || profile.name, avatar: page.avatar || profile.avatar, profile: profile.profile, complete: true, note: 'Checked the latest Reels; older saved songs were kept.' });
          if (!page.hasMore) return finish({ codes: [...found], artwork, likeCounts, viewCounts, name: page.name || profile.name, avatar: page.avatar || profile.avatar, profile: profile.profile, complete: kind === 'reels',
            note: kind === 'posts' ? 'Imported all Reels listed on the profile grid. Reels hidden from that grid could not be checked.' : null });
          if (!page.next || cursors.has(page.next) || found.size >= 5000) break;
          cursors.add(page.next);
          await delay(850, undefined, { signal: this.signal });
          page = await this.evaluate(readBrowserConnection, username, kind, String(userId), page.next);
          if (page?.stop) throw Object.assign(new Error(page.error), { stopImport: true });
        }
        if (found.size) return finish({ codes: [...found], artwork, likeCounts, viewCounts, name: profile.name, avatar: profile.avatar, profile: profile.profile, complete: false, note: 'Instagram stopped pagination before the full list could be confirmed. Import again to retry.' });
      }
    }
    if (!profile?.codes?.length) {
      // The Reels surface can render an empty grid. The main profile may still
      // expose videos, but can omit Reels the creator hid from their profile grid.
      profileFallback = true;
      await this.command('navigate', { url: `https://www.instagram.com/${username}/`, newTab: false });
      for (let attempt = 0; attempt < 16; attempt++) {
        await delay(750, undefined, { signal: this.signal });
        const page = await this.evaluate(readProfilePage, username, false);
        if (page?.stop) throw Object.assign(new Error(page.error), { stopImport: true });
        if (page?.error) { lastError = page.error; continue; }
        profile = page;
        if (page?.codes?.length || page?.empty) break;
      }
    }
    if (!profile) throw new Error(lastError || 'Instagram did not load this profile. Try opening it in your browser first.');
    if (profile.empty) throw new Error('The Posts grid is empty and the Reels list could not be verified. Refresh the public profile identity before resuming.');
    profileFallback = true;
    let complete = false;
    for (let pass = 0; pass < 160; pass++) {
      this.signal?.throwIfAborted();
      const page = await this.evaluate(readProfilePage, username, true);
      if (page?.error) throw Object.assign(new Error(page.error), { stopImport: !!page.stop });
      const previous = found.size;
      for (const code of page.codes ?? []) found.add(code);
      onProgress(found.size);
      if (incremental && pass >= 3 && found.size) return { codes: [...found], artwork, likeCounts, viewCounts, name: profile.name, avatar: profile.avatar, profile: profile.profile, complete: false, note: 'Checked recent Reels visible on the profile grid. Reels hidden from that grid could not be checked.' };
      idle = previous === found.size && page.end && !page.loading ? idle + 1 : 0;
      if (idle >= 5) { complete = true; break; }
      if (found.size >= 1000) break;
      await delay(1250, undefined, { signal: this.signal });
    }
    if (!found.size) throw new Error('No Reels were visible. Sign in to Instagram in your browser and try again.');
    return { codes: [...found], name: profile.name, avatar: profile.avatar, complete: complete && !profileFallback,
      note: profileFallback ? 'Imported Reels visible on the profile grid. Instagram’s Reels tab did not load, so Reels hidden from the grid may be missing.' : complete ? null : 'Reached the discovery limit; more Reels may exist.' };
  }
  async media(username, code) {
    shortcodeToId(code);
    const cached = this.discoveredMedia.get(`${username}:${code}`);
    if (cached) return cached;
    if (this.mediaPages) return this.pageMedia(username, code);
    const result = await this.evaluate(readReelInfo, username, shortcodeToId(code));
    if (result?.usePage) { this.mediaPages = true; return this.pageMedia(username, code); }
    if (result?.error) {
      const error = new Error(result.error);
      error.stopImport = result.stop;
      throw error;
    }
    return normalizeMedia(result?.item, username, code);
  }
  async pageMedia(username, code) {
    shortcodeToId(code); // Validate before putting a shortcode in the page URL.
    const current = await this.evaluate(readReelPage, code);
    if (current?.error) throw Object.assign(new Error(current.error), { stopImport: current.stop });
    if (current?.item) return normalizeMedia(current.item, username, code);
    try { await this.command('navigate', { url: `https://www.instagram.com/reel/${code}/`, newTab: false }); }
    catch (error) {
      // The bridge may miss a same-page completion event even though the page
      // loaded. Accept only the requested Reel with its author verified below.
      const loaded = await this.evaluate(readReelPage, code).catch(() => null);
      if (loaded?.error) throw Object.assign(new Error(loaded.error), { stopImport: loaded.stop });
      if (loaded?.item) return normalizeMedia(loaded.item, username, code);
      throw error;
    }
    for (let attempt = 0; attempt < 30; attempt++) {
      this.signal?.throwIfAborted();
      const result = await this.evaluate(readReelPage, code);
      if (result?.error) throw Object.assign(new Error(result.error), { stopImport: result.stop });
      if (result?.item) return normalizeMedia(result.item, username, code);
      await delay(350, undefined, { signal: this.signal });
    }
    throw new Error('Instagram’s Reel page did not finish loading. Retry this Reel later.');
  }
  async close() { await this.command('close_session', {}, true).catch(() => {}); }
}
