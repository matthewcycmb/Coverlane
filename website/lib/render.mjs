import { readFile } from 'node:fs/promises';
import { engagementCount, usesViews } from './engagement.mjs';
const engagementLabel = track => engagementCount(track) < 0 ? 'Music cover' : `${engagementCount(track).toLocaleString('en-US')} ${usesViews(track) ? 'views' : 'likes'}`;
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
const root = fileURLToPath(new URL('..', import.meta.url));
export const apiOrigin = process.env.SONGIFY_WEBSITE_API || 'https://ouofneypzbgrshoeaofx.supabase.co/functions/v1/songify';
const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const media = value => !value ? '/assets/coverlane-v2.png' : value.startsWith('assets/') ? '/' + value : `${apiOrigin}/media/${encodeURIComponent(value)}`;
export function normalizeProfile(p) {
  return { ...p, displayName: p.name || p.displayName || p.username, avatar: media(p.avatar), banner: p.banner ? media(p.banner) : null, instagramUrl: `https://www.instagram.com/${p.username}/`, websiteUrl: /^https?:\/\//.test(p.externalUrl || p.websiteUrl || '') ? p.externalUrl || p.websiteUrl : `https://www.instagram.com/${p.username}/`, monthlyListeners: p.monthlyListeners || 0, followers: p.followers || '—', tracks: (p.tracks || []).map(t => ({ ...t, artwork: media(t.artwork) })) };
}
function directory(profiles) { return profiles.map(p => `<a class="directory-creator" href="/artist/${escape(p.username)}/"><img src="${escape(media(p.avatar))}" width="72" height="72" alt=""><span><strong>${escape(p.name || p.displayName || p.username)}</strong><small>${p.tracks.length} songs</small></span></a>`).join('') || '<p>New creators are on the way.</p>'; }
function creatorPlaylists(profile, config) {
  const all = [{ id: '', name: profile.playlistName || profile.displayName, trackIds: profile.tracks.map(t => t.id) }, ...(profile.creatorPlaylists || [])];
  return all.map(p => { const tracks = p.trackIds.flatMap(id => { const t=profile.tracks.find(t=>t.id===id); return t?[t]:[]; }); return `<a class="playlist-card" href="${p.id ? `/artist/${escape(profile.username)}/?playlist=${escape(p.id)}` : escape(config.appStoreUrl)}"><div class="playlist-art">${tracks.slice(0,4).map(t=>`<img src="${escape(t.artwork)}" alt="" width="150" height="150">`).join('')}</div><div><h3>${escape(p.name)}</h3><p>${tracks.length} songs · By @${escape(profile.username)}</p></div></a>`; }).join('');
}
export async function fetchCatalog(route, { request = fetch, pause = delay } = {}) {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      // Catalog reads make several database round trips. Run beside the Oregon
      // database, not beside a potentially distant Vercel instance. A retry uses
      // automatic placement so an outage in this region can still recover.
      const r = await request(apiOrigin + route, { cache: 'no-store', signal: AbortSignal.timeout(12000),
        headers: attempt === 0 ? { 'x-region': process.env.SONGIFY_WEBSITE_REGION || 'us-west-2' } : {} });
      if (!r.ok) throw Object.assign(new Error(r.status === 404 ? 'This creator is no longer available.' : 'The catalog is temporarily unavailable.'),
        { status: r.status === 404 ? 404 : 503, retryable: r.status === 408 || r.status === 429 || r.status >= 500 });
      return await r.json();
    } catch (error) {
      // Read-only requests can retry a temporary connection/server failure.
      // Never reuse stale profiles or retry a definite removal/access denial.
      if (attempt || error.retryable === false || error.status === 404) throw error;
      await pause(300);
    }
  }
}
export async function renderSite(raw, { page = 'artist', catalog = [raw], query = new URLSearchParams() } = {}) {
  const fullProfile = normalizeProfile(raw);
  const selected = query.get('playlist') ? fullProfile.creatorPlaylists?.find(p => p.id === query.get('playlist')) : null;
  if (query.get('playlist') && !selected) throw Object.assign(new Error('Playlist not found.'), { status: 404 });
  const profile = selected ? { ...fullProfile, tracks: selected.trackIds.flatMap(id => { const t=fullProfile.tracks.find(t=>t.id===id); return t?[t]:[]; }) } : fullProfile;
const config = JSON.parse(await readFile(path.join(root, 'config.json'), 'utf8'));
const legal = JSON.parse(await readFile(path.join(root, 'legal.config.json'), 'utf8'));
if (!legal.operatorName?.trim() || !legal.operatorLocation?.trim() || !/^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i.test(legal.contactEmail) || !/^\d{4}-\d{2}-\d{2}$/.test(legal.effectiveDate)) throw new Error('legal.config.json needs the confirmed operator, location, contact email, and policy date.');
const storeUrl = new URL(config.appStoreUrl);
if (storeUrl.protocol !== 'https:' || storeUrl.hostname !== 'apps.apple.com' || !/\/id\d+/.test(storeUrl.pathname)) throw new Error('config.json needs a valid HTTPS App Store app URL.');
const configuredSiteUrl = config.siteUrl || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : '');
const origin = configuredSiteUrl ? new URL(configuredSiteUrl) : null;
if (origin && origin.protocol !== 'https:') throw new Error('siteUrl must be HTTPS when set.');
const profilePath = profile.username ? `/artist/${profile.username}/` : '/';
const appStoreId = storeUrl.pathname.match(/\/id(\d+)/)[1];
const metadata = (route, image = profile.banner || profile.tracks[0]?.artwork || profile.avatar) => origin ? `${image ? `<meta property="og:image" content="${escape(new URL(image, `${origin.origin}/`).href)}">` : ''}<meta property="og:url" content="${escape(new URL(route, origin).href)}"><link rel="canonical" href="${escape(new URL(route, origin).href)}">` : '';
const data = value => JSON.stringify(value).replace(/</g, '\\u003c');
const duration = value => `${Math.floor(value / 60)}:${String(Math.floor(value % 60)).padStart(2, '0')}`;
const legalPages = [
  { slug: 'support', label: 'Support', title: 'Coverlane Support', description: 'Help with playback, playlists, your profile, and reporting a problem.' },
  { slug: 'privacy', label: 'Privacy', title: 'Privacy Policy', description: 'What Coverlane uses, where your information stays, and the choices you have.' },
  { slug: 'cookies', label: 'Cookies', title: 'Cookies & Storage', description: 'Essential storage, optional analytics, and how to change your choices.' },
  { slug: 'terms', label: 'Terms', title: 'Terms of Service', description: 'The conditions for using Coverlane and how creator permissions work.' },
  { slug: 'copyright', label: 'Copyright', title: 'Copyright Policy', description: 'Creator opt-in, music rights, and how to report a concern or request a review.' },
];
const legalLinks = `<nav class="legal-links" aria-label="Legal">${legalPages.map(page => `<a href="/${page.slug}/">${page.label}</a>`).join('')}</nav>`;
const emailLink = (subject, body = '') => escape(`mailto:${legal.contactEmail}?subject=${encodeURIComponent(subject)}${body ? `&body=${encodeURIComponent(body)}` : ''}`);
const reportBody = 'Your name and contact email:\nRights owner / authority to act:\nWork or rights concerned:\nCoverlane page or track URL:\nOriginal source URL:\nWhy this use is unauthorized:\nRequested action:\nSupporting links or documentation:\n\nPlease confirm your good-faith belief that the use is not authorized by the owner, an authorized agent, or law, and that the information provided is accurate to the best of your knowledge.\n\nTyped or signed name:\n';
const tracks = profile.tracks.slice(0, 10).map((track, index) => `<li class="track-row" data-track-id="${escape(track.id)}"><span class="track-number" aria-hidden="true">${index + 1}</span><a class="track-link" href="${escape(config.appStoreUrl)}" data-track="${escape(track.id)}" aria-label="Listen to ${escape(track.title)} on Coverlane"><img class="track-art" src="${escape(track.artwork)}" alt="" width="52" height="52" loading="lazy"><span class="track-copy"><span class="track-title">${escape(track.title)}</span><span class="track-likes">${engagementLabel(track)}</span></span></a><span class="track-duration">${duration(track.duration)}</span><button class="track-options" data-options="${escape(track.id)}" aria-label="Options for ${escape(track.title)}" aria-haspopup="dialog"><svg class="icon" aria-hidden="true"><use href="#i-more"/></svg></button></li>`).join('\n');
const badges = `<a class="apple-download" href="${escape(config.appStoreUrl)}" aria-label="Download Coverlane on the App Store"><img src="/assets/landing/app-store-badge-black.svg" width="120" height="40" alt="Download on the App Store"></a><span class="android-download" aria-label="Android app not yet available"><span class="google-badge"><img src="/assets/landing/google-play-badge.png" width="646" height="250" alt="Google Play"></span><small>Not yet available</small></span>`;
const demoTracks = profile.tracks.slice(0, 3).map(track => `<a class="demo-track" href="${profilePath}?track=${escape(track.id)}"><img src="${escape(track.artwork)}" width="42" height="42" alt="" loading="lazy"><span><strong>${escape(track.title)}</strong><small>${engagementLabel(track)}</small></span><svg class="icon" aria-hidden="true"><use href="#l-play"/></svg></a>`).join('');
const spotlightTracks = profile.tracks.slice(0, 6).map(track => `<a class="spotlight-track" href="${profilePath}?track=${escape(track.id)}"><img src="${escape(track.artwork)}" width="229" height="229" alt="${escape(track.title)} artwork" loading="lazy"><h3>${escape(track.title)}</h3><p>${engagementLabel(track)} on Instagram</p><span><img src="${escape(profile.avatar)}" width="28" height="28" alt="" loading="lazy">${escape(profile.displayName)}</span></a>`).join('');
const replacements = {
  DISPLAY_NAME: escape(profile.displayName), BIO_HTML: escape(profile.biography || '').replace(/\n/g, '<br>'), BIO_TAGLINE: escape((profile.biography || 'Music on Coverlane').split('\n')[0]),
  CREATOR_PLAYLISTS: creatorPlaylists(fullProfile, config), CREATOR_DIRECTORY: directory(catalog),
  APP_STORE_URL: escape(config.appStoreUrl), APP_STORE_ID: appStoreId, PROFILE_PATH: profilePath,
  HERO_IMAGE: escape(profile.banner || profile.tracks[0]?.artwork || profile.avatar), AVATAR: escape(profile.avatar),
  INSTAGRAM_URL: escape(profile.instagramUrl), USERNAME: escape(profile.username), TRACK_COUNT: profile.tracks.length,
  FOLLOWERS: escape(profile.followers), LISTENERS: profile.monthlyListeners, ARTIST_URL: escape(profile.websiteUrl), TRACKS: tracks,
  PLAYLIST_ART: profile.tracks.slice(0, 4).map(track => `<img src="${escape(track.artwork)}" alt="" width="150" height="150" loading="lazy">`).join(''),
  PROFILE_DATA: data(profile), CONFIG_DATA: data({ appStoreUrl: config.appStoreUrl, profilePath, ...(selected ? { playlistName: selected.name } : {}) }),
  LANDING_CONFIG: data({ profilePath }), DOWNLOAD_BADGES: badges, DEMO_TRACKS: demoTracks, SPOTLIGHT_TRACKS: spotlightTracks,
  LEGAL_LINKS: legalLinks, OPERATOR_NAME: escape(legal.operatorName), OPERATOR_LOCATION: escape(legal.operatorLocation),
  CONTACT_EMAIL: escape(legal.contactEmail), CONTACT_MAILTO: emailLink('Coverlane inquiry'), PRIVACY_MAILTO: emailLink('Coverlane privacy request'),
  COPYRIGHT_MAILTO: emailLink('Coverlane copyright report', reportBody),
  CREATOR_MAILTO: emailLink('Coverlane creator opt-in review', 'Creator name and profile URL:\nSpecific tracks / artwork / video for review:\nRights I own or am authorized to license:\nCover songs, samples, collaborators, or third-party material:\nSupporting permissions and licences:\nProposed uses, territory, duration, and payment terms:\n\nI am requesting a rights review before publication. This inquiry is not itself a licence grant.\n'),
};
function replaceTokens(template, values) {
  return template.replace(/\{\{([A-Z_]+)\}\}/g, (_, key) => {
    if (!(key in values)) throw new Error(`Unknown template variable: ${key}`);
    return values[key];
  });
}
async function render(filename, route, extra = {}) {
  const template = await readFile(path.join(root, filename), 'utf8');
  return replaceTokens(template, { ...replacements, SITE_META: metadata(route), ...extra });
}
  let html = await render(page === 'home' ? 'index.html' : 'profile.html', page === 'home' ? '/' : profilePath);
  if (selected) html = html.replace('<h2 id="music-title">Popular</h2>', `<h2 id="music-title">${escape(selected.name)}</h2>`);
  if (query.get('track') && !profile.tracks.some(t => t.id === query.get('track'))) throw Object.assign(new Error('This song is no longer available.'), { status: 404 });
  return html;
}
