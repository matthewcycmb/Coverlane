import { readFile } from 'node:fs/promises';

// Run after deploying an update to public pages. The verification value is never logged.
const root = new URL('../', import.meta.url);
const { siteUrl } = JSON.parse(await readFile(new URL('config.json', root), 'utf8'));
const { key } = JSON.parse(await readFile(new URL('indexnow.config.json', root), 'utf8'));
if (!/^[a-f0-9]{32}$/.test(key)) throw new Error('Invalid IndexNow configuration.');
const origin = new URL(siteUrl).origin;
const request = async (url) => {
  const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
  if (!response.ok) throw new Error(`Public site check failed (HTTP ${response.status}).`);
  return response.text();
};
const keyLocation = `${origin}/${key}.txt`;
if ((await request(keyLocation)).trim() !== key) throw new Error('Deploy the ownership file before submitting URLs.');
const sitemap = await request(`${origin}/sitemap.xml`);
const decode = (value) => value.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
const urlList = [...new Set([...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map((match) => decode(match[1])))];
if (!urlList.length || urlList.length > 10000 || urlList.some((url) => new URL(url).origin !== origin)) throw new Error('Sitemap must contain 1–10,000 URLs from Coverlane’s canonical origin.');
if (process.argv.includes('--dry-run')) {
  console.log(`IndexNow preflight passed for ${urlList.length} public URLs. No submission sent.`);
} else {
  const response = await fetch('https://api.indexnow.org/indexnow', {
    method: 'POST', headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ host: new URL(origin).hostname, key, keyLocation, urlList }),
    signal: AbortSignal.timeout(30000),
  });
  if (response.status !== 200 && response.status !== 202) throw new Error(`IndexNow submission failed (HTTP ${response.status}).`);
  console.log(`IndexNow received ${urlList.length} public URLs (HTTP ${response.status})${response.status === 202 ? '; ownership validation is pending' : ''}. This is a submission receipt, not an indexing guarantee.`);
}
