import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import artist from '../api/artist.js';
import home from '../api/home.js';
import sitemap from '../api/sitemap.js';
import app from '../api/app.js';
import catalog from '../api/catalog.js';
import playlist from '../api/playlist.js';
import leaderboard from '../api/leaderboard.js';
import open from '../api/open.js';

const root = path.resolve(fileURLToPath(new URL('../dist/', import.meta.url)));
const port = Number(process.env.SONGIFY_WEBSITE_PORT || 4173);
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.svg': 'image/svg+xml', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml', '.woff2': 'font/woff2' };

const server = createServer(async (request, response) => {
  try {
    if (request.method !== 'GET' && request.method !== 'HEAD') { response.writeHead(405, { Allow: 'GET, HEAD' }); response.end(); return; }
    const pathname = decodeURIComponent(new URL(request.url || '/', 'http://localhost').pathname);
    if (/^\/open\/?$/.test(pathname)) return open(request, response);
    if(pathname==='/api/catalog')return await catalog(request,response);
    if(/^\/playlist\/artist\/[^/]+\/?$/.test(pathname))return await playlist(request,response);
    if(/^\/(creator|search|library|playlist|mix|profile|settings|login|signup|reset|recover|auth|shared)(\/|$)/.test(pathname))return await app(request,response);
    if (pathname === '/') return await home(request, response);
    if (/^\/leaderboard\/?$/.test(pathname)) return await leaderboard(request, response);
    if (pathname.startsWith('/artist/')) return await artist(request, response);
    if (pathname === '/sitemap.xml') return await sitemap(request, response);
    let file = path.resolve(root, `.${pathname === '/' ? '/index.html' : pathname}`);
    if (!file.startsWith(`${root}${path.sep}`) && file !== path.join(root, 'index.html')) { response.writeHead(403); response.end(); return; }
    let details = await stat(file);
    if (details.isDirectory()) {
      if (!pathname.endsWith('/')) { response.writeHead(308, { Location: `${pathname}/${new URL(request.url, 'http://localhost').search}` }); response.end(); return; }
      file = path.join(file, 'index.html');
      details = await stat(file);
    }
    if (!details.isFile()) throw new Error('Not a file');
    const body = await readFile(file);
    response.writeHead(200, { 'Content-Type': pathname === '/.well-known/apple-app-site-association' ? 'application/json' : types[path.extname(file)] || 'application/octet-stream', 'Content-Length': body.length, 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' });
    response.end(request.method === 'HEAD' ? undefined : body);
  } catch { response.writeHead(404, { 'Content-Type': 'text/plain' }); response.end('Not found'); }
});
server.listen(port, '127.0.0.1', () => console.log(`Coverlane profile website: http://127.0.0.1:${port}`));
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => server.close(() => process.exit(0)));
