import { comparePopularity } from './engagement.mjs';
/** @typedef {import('../src/types').Catalog} Catalog */
/** @typedef {import('../src/types').Creator} Creator */
/** @typedef {import('../src/types').Track} Track */
/**
 * @typedef {object} PageDescription
 * @property {'home'|'artist'|'playlist'|'leaderboard'|'private'|'missing'} kind
 * @property {string} name
 * @property {string} title
 * @property {string} description
 * @property {string} canonical
 * @property {string} robots
 * @property {string|null} view
 * @property {Creator|null} artist
 * @property {Track[]} tracks
 */

export const HOME_TITLE = 'Coverlane - Web Player: Listen to Music Covers';
export const HOME_DESCRIPTION = 'Listen to music covers on Coverlane. Discover talented creators, explore their playlists and play free previews. Sign up to listen to full covers and save favorites.';
export const HOME_INTRO = 'Listen to music covers and discover the creators behind them on Coverlane. Explore artists and playlists, and play free previews. Create a free account to listen to full covers, save favorites and build your own playlists.';
export const INDEX_ROBOTS = 'index, follow, max-image-preview:large';
export const PRIVATE_ROBOTS = 'noindex, follow';
/** @param {string} value */
const concise = (value) => value.replace(/\s+/g, ' ').trim();

/**
 * Shared by the HTTP response and SPA navigation, so canonical URLs and titles agree.
 * Track links retain their existing playback behavior and canonicalize to their artist.
 * @param {Catalog|null} catalog
 * @param {string} pathname
 * @param {string} search
 * @param {string} siteUrl
 * @returns {PageDescription}
 */
export function describePage(catalog, pathname = '/', search = '', siteUrl = 'https://coverlane.app') {
  const origin = new URL(siteUrl).origin;
  const params = new URLSearchParams(search);
  const path = pathname.replace(/\/+$/, '') || '/';
  const parts = path.split('/').filter(Boolean);
  /** @type {PageDescription} */
  const page = {
    kind: 'private', name: 'Coverlane', title: 'Coverlane — Web Player',
    description: HOME_DESCRIPTION, canonical: origin + path,
    robots: PRIVATE_ROBOTS, view: null, artist: null, tracks: [],
  };
  if (path === '/') {
    const view = params.get('view');
    page.kind = 'home';
    page.robots = INDEX_ROBOTS;
    page.view = ['music', 'artists', 'playlists', 'covers', 'mixes'].includes(view || '') ? view : null;
    page.name = page.view === 'music' ? 'Trending Songs' : page.view === 'artists' ? 'Popular Artists' : page.view === 'playlists' ? 'Most loved playlists' : page.view === 'covers' ? 'Your favorite covers' : page.view === 'mixes' ? 'Your mixes' : 'Coverlane';
    if (page.view === 'covers' || page.view === 'mixes') page.robots = PRIVATE_ROBOTS;
    page.title = page.view ? `${page.name} | Coverlane` : HOME_TITLE;
    page.canonical = origin + '/' + (page.view ? `?view=${page.view}` : '');
    if (page.view === 'artists') page.description = 'Discover the artists behind your favorite music covers on Coverlane. Explore creator profiles, browse their songs and find your next favorite.';
    if (page.view === 'playlists') page.description = 'Explore the most loved playlists on Coverlane. Discover each artist’s top songs in public Best of collections and sign in to start listening.';
    if (page.view === 'music') page.description = 'Explore trending music covers on Coverlane, drawn from each creator’s most loved songs. Find a new favorite and sign in to listen.';
    return page;
  }
  const publicPlaylist = parts[0] === 'playlist' && parts[1] === 'artist' && parts.length === 3;
  if (path === '/leaderboard') {
    return { ...page, kind: 'leaderboard', name: 'Creator leaderboard', title: 'Live Creator Leaderboard | Coverlane',
      description: 'Follow the Coverlane creator leaderboard, ranked by unique monthly listeners. Discover the artists people are listening to, with rankings that update automatically.',
      robots: INDEX_ROBOTS };
  }
  if ((parts[0] === 'artist' && parts.length === 2) || publicPlaylist) {
    const username = parts[publicPlaylist ? 2 : 1];
    const artist = catalog?.playlists.find((p) => p.username === username);
    if (!artist) return { ...page, kind: 'missing', name: 'Page not found', title: 'Page not found | Coverlane' };
    page.artist = artist;
    page.tracks = [...artist.tracks].sort(comparePopularity);
    const customId = !publicPlaylist && params.get('playlist');
    const custom = customId ? artist.creatorPlaylists?.find((p) => p.id === customId) : null;
    const fullPlaylist = !publicPlaylist && !customId && params.get('view') === 'songs';
    if ((customId && !custom) || (params.has('track') && !artist.tracks.some((t) => t.id === params.get('track'))))
      return { ...page, kind: 'missing', name: 'Page not found', title: 'Page not found | Coverlane', robots: PRIVATE_ROBOTS };
    page.kind = publicPlaylist || custom || fullPlaylist ? 'playlist' : 'artist';
    if (fullPlaylist) page.view = 'songs';
    page.name = publicPlaylist ? `Best of ${artist.name}` : custom?.name || (fullPlaylist ? artist.playlistName || `${artist.name}'s playlist` : artist.name);
    if (publicPlaylist) page.tracks = page.tracks.slice(0, 15);
    if (custom) page.tracks = custom.trackIds.flatMap((id) => artist.tracks.find((t) => t.id === id) || []);
    page.canonical = publicPlaylist ? `${origin}/playlist/artist/${encodeURIComponent(username)}` : `${origin}/artist/${encodeURIComponent(username)}/${custom ? `?playlist=${encodeURIComponent(custom.id)}` : fullPlaylist ? '?view=songs' : ''}`;
    page.robots = INDEX_ROBOTS;
    page.title = page.kind === 'playlist' ? `${page.name} — Playlist | Coverlane` : `${artist.name} — Songs & Covers | Coverlane`;
    page.description = concise(page.kind === 'playlist'
      ? `${page.name} on Coverlane: ${page.tracks.length} songs by ${artist.name}. Explore the playlist and sign in to listen, save favorites and discover more music covers.`
      : `Explore ${artist.name} (@${artist.username}) on Coverlane. Browse ${page.tracks.length} songs and music covers, discover their most loved tracks and sign in to listen.`);
    return page;
  }
  const privateNames = /** @type {Record<string, string>} */ ({ creator: 'Creator studio', login: 'Log in', signup: 'Sign up', reset: 'Reset your password', recover: 'Choose a new password', auth: 'Account sign-in', search: 'Search', library: 'Your Library', profile: 'Your profile', settings: 'Settings', playlist: 'Your playlist', mix: 'Your mix' });
  page.name = privateNames[parts[0]] || 'Page not found';
  page.title = `${page.name} | Coverlane`;
  if (!privateNames[parts[0]]) page.kind = 'missing';
  return page;
}
