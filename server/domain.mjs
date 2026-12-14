import { engagementCount } from '../supabase/functions/_shared/catalog.mjs';
const RESERVED = new Set(['p', 'reel', 'reels', 'stories', 'explore', 'direct', 'accounts', '__proto__', 'constructor', 'prototype']);

export function parseProfile(input) {
  let name = String(input ?? '').trim();
  if (name.includes('/')) {
    let url;
    try { url = new URL(/^https?:\/\//i.test(name) ? name : `https://${name}`); }
    catch { throw new Error('Paste an Instagram profile URL or @username.'); }
    if (!['instagram.com', 'www.instagram.com'].includes(url.hostname.toLowerCase()) || url.protocol !== 'https:' || url.username || url.password || url.port) {
      throw new Error('Use a public instagram.com profile URL.');
    }
    const parts = url.pathname.split('/').filter(Boolean);
    if (parts.length > 2 || (parts[1] && parts[1] !== 'reels')) throw new Error('Paste a profile link, rather than a single post.');
    name = parts[0] ?? '';
  }
  name = name.replace(/^@/, '').toLowerCase();
  if (!/^[a-z0-9_][a-z0-9_.]{0,29}$/.test(name) || RESERVED.has(name)) throw new Error('Enter a valid Instagram username.');
  return name;
}

export function parseImportProfile(input) {
  const value = String(input ?? '').trim();
  if (/^(?:https:\/\/)?(?:www\.)?tiktok\.com\//i.test(value)) {
    const url = new URL(value.startsWith('https://') ? value : `https://${value}`);
    if (url.protocol !== 'https:' || url.username || url.password || url.port || !['tiktok.com', 'www.tiktok.com'].includes(url.hostname)) throw new Error('Use a public TikTok profile URL.');
    const match = url.pathname.match(/^\/@([a-zA-Z0-9_][a-zA-Z0-9_.]{0,23})\/?$/);
    if (!match) throw new Error('Paste a TikTok profile link, rather than a video.');
    return { username: parseProfile(match[1]), source: 'tiktok' };
  }
  return { username: parseProfile(input), source: 'instagram' };
}

export function shortcodeToId(code) {
  if (!/^[\w-]{5,20}$/.test(code)) throw new Error('Invalid Reel identifier.');
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
  return [...code].reduce((id, char) => id * 64n + BigInt(alphabet.indexOf(char)), 0n).toString();
}

export function assertMediaUrl(value) {
  const url = new URL(value);
  if (url.protocol !== 'https:' || url.username || url.password || url.port || !['fbcdn.net', 'cdninstagram.com', 'tiktokcdn.com', 'tiktok.com'].some(domain => url.hostname.endsWith(`.${domain}`))) {
    throw new Error('The source returned an unsupported media host.');
  }
  return url.href;
}

export function normalizeTikTokMedia(item, username) {
  const code = String(item?.id || '');
  if (!/^\d{15,22}$/.test(code)) throw new Error('Invalid TikTok video identifier.');
  if (item?.author?.uniqueId?.toLowerCase() !== username) throw new Error('This TikTok does not belong to the requested profile.');
  if (item.privateItem || item.secret || item.author.privateAccount || item.isProhibited) throw new Error('Only public TikTok videos can be imported.');
  if (!item.video?.playAddr || item.video?.duration <= 0) throw new Error('This TikTok has no downloadable video.');
  return {
    code, title: trackTitle(item.desc, code), caption: String(item.desc || '').slice(0, 4000),
    likeCount: normalizeLikeCount(item.stats?.diggCount), duration: Number(item.video.duration),
    publishedAt: item.createTime ? new Date(Number(item.createTime) * 1000).toISOString() : null,
    sourceUrl: `https://www.tiktok.com/@${username}/video/${code}`, videoUrl: assertMediaUrl(item.video.playAddr),
    artist: { username, name: item.author.nickname || username, avatarUrl: item.author.avatarLarger || item.author.avatarMedium || null },
  };
}

export function trackTitle(caption, code) {
  const lines = String(caption ?? '').split('\n').map(line => line.trim()).filter(line => line && !/^[.#@]|^(collecting|follow|tag |processor|guitar |strings |email|dm |open for|save |share )/i.test(line));
  const title = lines[0]?.replace(/\s+#.*$/, '').trim();
  return title ? title.slice(0, 100) : `Reel ${code}`;
}

export function normalizeLikeCount(value, hidden = false) {
  return !hidden && typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : null;
}

// Unknown/hidden counts come after genuine zeroes. Dates and IDs break ties stably.
export function comparePopularity(a, b) {
  return engagementCount(b) - engagementCount(a)
    || (b.publishedAt ?? '').localeCompare(a.publishedAt ?? '')
    || a.id.localeCompare(b.id);
}

export function normalizeMedia(item, username, code) {
  if (!item || item.code !== code) throw new Error('Instagram returned a different Reel.');
  const authors = [item.user, item.owner, ...(item.coauthor_producers ?? [])].filter(Boolean);
  const author = authors.find(user => user.username?.toLowerCase() === username);
  if (!author) throw new Error('This Reel does not belong to the requested profile.');
  if (author.is_private) throw new Error('Only public profiles can be imported.');
  if (!item.video_versions?.length || item.has_audio === false) throw new Error('This Reel has no downloadable audio.');
  // The retained stream also supplies full-screen covers and Story exports.
  // Picking the smallest variant permanently discards that detail at import.
  const video = [...item.video_versions].sort((a, b) => (Number(b.width) || 0) - (Number(a.width) || 0) || (Number(b.height) || 0) - (Number(a.height) || 0))[0];
  return {
    code, title: trackTitle(item.caption?.text, code), caption: String(item.caption?.text ?? '').slice(0, 4000),
    likeCount: normalizeLikeCount(item.like_count, item.like_and_view_counts_disabled),
    viewCount: normalizeLikeCount(item.play_count ?? item.ig_play_count ?? item.view_count),
    duration: Number(item.video_duration) || 0, publishedAt: item.taken_at ? new Date(item.taken_at * 1000).toISOString() : null,
    sourceUrl: `https://www.instagram.com/reel/${code}/`, videoUrl: assertMediaUrl(video.url),
    artist: { username, name: author.full_name || username, avatarUrl: author.profile_pic_url || null },
  };
}
