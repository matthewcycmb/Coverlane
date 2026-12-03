import { fetchCatalog } from '../lib/render.mjs';
import { escapeHtml } from '../lib/seo.mjs';
export function sitemapHandler(load = fetchCatalog) { return async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store'); res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  try {
    const { playlists } = await load('/api/library');
    const routes = ['/', '/leaderboard', '/?view=music', '/?view=artists', '/?view=playlists', '/support/', ...playlists.flatMap(p => [`/artist/${encodeURIComponent(p.username)}/`, ...(p.tracks.length ? [`/playlist/artist/${encodeURIComponent(p.username)}`] : []), ...(p.creatorPlaylists || []).map(list => `/artist/${encodeURIComponent(p.username)}/?playlist=${encodeURIComponent(list.id)}`)])];
    // Only this public URL list is cached. Artist pages and playback authorization
    // still recheck the live catalog; transient catalog failures aren't cached.
    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=300, stale-while-revalidate=3600');
    res.end(`<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${[...new Set(routes)].map(route => `<url><loc>${escapeHtml('https://coverlane.app' + route)}</loc></url>`).join('')}</urlset>`);
  } catch { res.statusCode = 503; res.setHeader('Retry-After', '60'); res.end('Catalog temporarily unavailable'); }
}; }
export default sitemapHandler();
