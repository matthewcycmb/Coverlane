// Installed apps receive /open as a Universal Link. Browsers land on the
// original public page; no account URL or arbitrary external redirect is allowed.
import { contentFallback } from '../lib/app-links.mjs';
export { contentFallback };
export default function handler(req, res) {
  const url = new URL(req.url, 'https://coverlane.app');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Location', contentFallback(req.query?.link || url.searchParams.get('link')));
  res.statusCode = 302;
  res.end();
}
