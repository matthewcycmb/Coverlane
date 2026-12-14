// Public content identifiers only. Never accept an arbitrary redirect, media
// credential, account-management route, or private listener playlist ID.
export type ContentDestination =
  | { kind: 'creator'; username: string }
  | { kind: 'song'; username: string; trackId: string }
  | { kind: 'playlist'; username: string; playlistId?: string; bestOf?: boolean }
  | { kind: 'shared'; token: string };

export const CONTENT_ORIGIN = 'https://coverlane.app';
const hosts = new Set(['coverlane.app', 'www.coverlane.app', 'coverlane.vercel.app', 'songify-profile.vercel.app']);
const handle = (value: string) => /^[a-z\d._]{1,64}$/i.test(value) && !/^\.+$/.test(value);
const identifier = (value: string | null): value is string => !!value && value.length <= 256 && !/[\u0000-\u001f\u007f]/.test(value);
const uuid = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i;

export function parseContentLink(input: string, depth = 0): ContentDestination | null {
  if (typeof input !== 'string' || input.length > 4096 || depth > 2 || /[\r\n\t\\]/.test(input)) return null;
  try {
    const url = new URL(input.trim(), CONTENT_ORIGIN);
    const native = url.protocol === 'coverlane:' || url.protocol === 'songify:';
    if (url.username || url.password || url.port || (!native && (url.protocol !== 'https:' || !hosts.has(url.hostname)))) return null;
    const pathname = native ? `/${url.hostname}${url.pathname}`.replace(/^\/\/+/, '/') : url.pathname;
    const parts = pathname.split('/').filter(Boolean).map(decodeURIComponent);
    if (parts[0] === 'open' && parts.length === 1) {
      const link = url.searchParams.get('link');
      return link ? parseContentLink(link, depth + 1) : null;
    }
    if (parts[0] === 'shared' && parts.length === 2 && uuid.test(parts[1])) return { kind: 'shared', token: parts[1].toLowerCase() };
    if (parts[0] === 'playlist' && parts[1] === 'artist' && parts.length === 3 && handle(parts[2])) return { kind: 'playlist', username: parts[2].toLowerCase(), bestOf: true };
    if (native && parts[0] === 'playlist' && parts.length === 2 && handle(parts[1])) return { kind: 'playlist', username: parts[1].toLowerCase() };
    if (native && parts[0] === 'creator-playlist' && parts.length === 3 && handle(parts[1]) && identifier(parts[2])) return { kind: 'playlist', username: parts[1].toLowerCase(), playlistId: parts[2] };
    if (parts[0] !== 'artist' || parts.length !== 2 || !handle(parts[1])) return null;
    const username = parts[1].toLowerCase();
    // A duplicated identity parameter is ambiguous; do not silently pick one.
    if (['track', 'playlist', 'view'].some(key => url.searchParams.getAll(key).length > 1)) return null;
    if (url.searchParams.has('track')) {
      const trackId = url.searchParams.get('track');
      return identifier(trackId) ? { kind: 'song', username, trackId } : null;
    }
    if (url.searchParams.has('playlist')) {
      const playlistId = url.searchParams.get('playlist');
      return identifier(playlistId) ? { kind: 'playlist', username, playlistId } : null;
    }
    return url.searchParams.get('view') === 'songs' ? { kind: 'playlist', username } : { kind: 'creator', username };
  } catch { return null; }
}

export function contentWebURL(destination: ContentDestination) {
  if (destination.kind === 'shared') return `${CONTENT_ORIGIN}/shared/${destination.token}`;
  if (destination.kind === 'playlist' && destination.bestOf) return `${CONTENT_ORIGIN}/playlist/artist/${encodeURIComponent(destination.username)}`;
  const url = new URL(`/artist/${encodeURIComponent(destination.username)}/`, CONTENT_ORIGIN);
  if (destination.kind === 'song') url.searchParams.set('track', destination.trackId);
  if (destination.kind === 'playlist') {
    if (destination.playlistId) url.searchParams.set('playlist', destination.playlistId);
    else url.searchParams.set('view', 'songs');
  }
  return url.href;
}

export function contentNativePath(destination: ContentDestination, intentId = '') {
  if (destination.kind === 'shared') return `/shared/${destination.token}`;
  const user = encodeURIComponent(destination.username);
  if (destination.kind === 'playlist' && destination.playlistId) return `/(tabs)/(home)/creator-playlist/${user}/${encodeURIComponent(destination.playlistId)}`;
  const query = new URLSearchParams();
  if (destination.kind === 'song') { query.set('track', destination.trackId); query.set('linkIntent', intentId); }
  if (destination.kind === 'playlist' && destination.bestOf) query.set('bestOf', '1');
  return `/(tabs)/(home)/playlist/${user}${query.size ? `?${query}` : ''}`;
}

export function contentAppURL(destination: ContentDestination) {
  // Keep the public route in custom-scheme fallbacks. Older installed builds
  // already understand artist routes; the new native-intent hook normalizes
  // them into the same persisted handoff as a Universal Link.
  const url = new URL(contentWebURL(destination));
  return `coverlane://${url.pathname}${url.search}`;
}

export function incomingSystemPath(path: string) {
  const destination = parseContentLink(path);
  if (destination) return `/open?link=${encodeURIComponent(contentWebURL(destination))}`;
  // Leave internal navigation and OAuth untouched. Unknown web URLs must not be
  // interpreted as native account actions, even if they resemble an app route.
  if (/^https?:/i.test(path)) return '/open';
  return path;
}
