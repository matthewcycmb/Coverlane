import {build} from 'esbuild';
import { apiOrigin } from '../lib/render.mjs';
import { INDEX_ROBOTS, PRIVATE_ROBOTS } from '../lib/page-meta.mjs';
import { readFile, writeFile, mkdir, cp, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
try { process.loadEnvFile(path.join(root, '.env.local')); } catch (error) { if (error.code !== 'ENOENT') throw error; }
const analyticsToken = process.env.POSTHOG_PROJECT_TOKEN || '';
const analyticsHost = process.env.POSTHOG_HOST || 'https://us.i.posthog.com';
const output = path.join(root, 'dist');
const config = JSON.parse(await readFile(path.join(root, 'config.json'), 'utf8'));
const legal = JSON.parse(await readFile(path.join(root, 'legal.config.json'), 'utf8'));
if (!legal.operatorName?.trim() || !legal.operatorLocation?.trim() || !/^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i.test(legal.contactEmail) || !/^\d{4}-\d{2}-\d{2}$/.test(legal.effectiveDate)) throw new Error('legal.config.json needs the confirmed operator, location, contact email, and policy date.');
const storeUrl = new URL(config.appStoreUrl);
if (storeUrl.protocol !== 'https:' || storeUrl.hostname !== 'apps.apple.com' || !/\/id\d+/.test(storeUrl.pathname)) throw new Error('config.json needs a valid HTTPS App Store app URL.');
const configuredSiteUrl = config.siteUrl || (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : '');
const origin = configuredSiteUrl ? new URL(configuredSiteUrl) : null;
if (origin && origin.protocol !== 'https:') throw new Error('siteUrl must be HTTPS when set.');
const profilePath = '/';
const appStoreId = storeUrl.pathname.match(/\/id(\d+)/)[1];
const metadata = (route, image = null) => origin ? `${image ? `<meta property="og:image" content="${escape(new URL(image, `${origin.origin}/`).href)}">` : ''}<meta property="og:url" content="${escape(new URL(route, origin).href)}"><link rel="canonical" href="${escape(new URL(route, origin).href)}">` : '';
const escape = value => String(value).replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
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
const replacements = {
  PROFILE_PATH: profilePath,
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
const legalDocuments = await Promise.all(legalPages.map(async page => {
  const content = replaceTokens(await readFile(path.join(root, 'legal', `${page.slug}.html`), 'utf8'), replacements);
  const headings = [...content.matchAll(/<section id="([a-z-]+)"><h2>([^<]+)<\/h2>/g)];
  const toc = headings.map(([, id, title]) => `<a href="#${id}">${escape(title)}</a>`).join('');
  const route = `/${page.slug}/`;
  const policyDate = ['privacy', 'cookies'].includes(page.slug) ? (legal.privacyEffectiveDate || legal.effectiveDate) : legal.effectiveDate;
  const html = await render('legal.html', route, {
    SITE_META: metadata(route, null), LEGAL_TITLE: page.title, LEGAL_DESCRIPTION: page.description,
    // Policies stay accessible through the footer, but aren't brand-search landing pages.
    LEGAL_ROBOTS: page.slug === 'support' ? INDEX_ROBOTS : PRIVATE_ROBOTS,
    LEGAL_DATE: policyDate, LEGAL_DATE_LABEL: new Date(`${policyDate}T12:00:00Z`).toLocaleDateString('en-CA', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' }),
    LEGAL_NAV: legalPages.map(item => `<a href="/${item.slug}/"${item.slug === page.slug ? ' aria-current="page"' : ''}>${item.label}</a>`).join(''),
    LEGAL_TOC: toc, LEGAL_CONTENT: content,
    LEGAL_SCRIPTS: (page.slug === 'copyright' ? `<script id="legal-config" type="application/json">${data({ email: legal.contactEmail, catalogUrl: apiOrigin })}</script><script src="/legal.js" defer></script>` : '') + '<link rel="stylesheet" href="/privacy-controls.css"><script src="/privacy-controls.js" defer></script>',
  });
  return { route, html };
}));
await rm(output, { recursive: true, force: true });
await mkdir(output, { recursive: true });
// Leave / and /sitemap.xml to the live API handlers; static files take precedence on Vercel.
// Creator paths are resolved live by api/artist.js, including deletion/404 responses.
for (const { route, html } of legalDocuments) {
  await mkdir(path.join(output, route), { recursive: true });
  await writeFile(path.join(output, route, 'index.html'), html);
}
await cp(path.join(root, 'assets'), path.join(output, 'assets'), { recursive: true });
await cp(path.join(root, 'public/.well-known'), path.join(output, '.well-known'), { recursive: true });
for (const file of ['app.js', 'styles.css', 'fonts.css', 'focus.js', 'landing.js', 'landing.css', 'legal.css', 'legal.js']) await cp(path.join(root, file), path.join(output, file));
await writeFile(path.join(output, 'robots.txt'), `User-agent: *\nAllow: /\nDisallow: /api/\n${origin ? `Sitemap: ${origin.origin}/sitemap.xml\n` : ''}`);
const indexNow = JSON.parse(await readFile(path.join(root, 'indexnow.config.json'), 'utf8'));
if (!/^[a-f0-9]{32}$/.test(indexNow.key)) throw new Error('Invalid IndexNow verification configuration.');
await writeFile(path.join(output, `${indexNow.key}.txt`), indexNow.key);
console.log(`Built static assets and ${legalDocuments.length} legal pages; home, creator pages, and sitemap read the live catalog.`);
if (config.appStoreLinkIsPlaceholder) console.log('App Store links and the native Safari banner use the user-provided Konvo placeholder. Replace appStoreUrl in website/config.json when Coverlane is listed.');

// A classic bundle at the end of the initial shell runs before the stream ends.
// WebKit can postpone async module execution until EOF, delaying interactivity.
await build({entryPoints:[path.join(root,'src/main.tsx')],bundle:true,external:['/assets/*'],format:'iife',target:['es2022','safari16'],jsx:'automatic',minify:true,outfile:path.join(output,'player.js'),define:{'process.env.NODE_ENV':'"production"','__COVERLANE_ANALYTICS_ENABLED__':JSON.stringify(!!analyticsToken)},metafile:true}).then(async result=>writeFile(path.join(root,'.bundle-meta.json'),JSON.stringify(result.metafile)));
await build({entryPoints:[path.join(root,'src/analytics-entry.ts')],bundle:true,format:'iife',target:['es2022','safari16'],minify:true,outfile:path.join(output,'analytics.js'),define:{'process.env.NODE_ENV':'"production"','__COVERLANE_POSTHOG_TOKEN__':JSON.stringify(analyticsToken),'__COVERLANE_POSTHOG_HOST__':JSON.stringify(analyticsHost)}});
await build({entryPoints:[path.join(root,'src/privacy-entry.ts')],bundle:true,format:'iife',target:['es2022','safari16'],minify:true,outfile:path.join(output,'privacy-controls.js'),define:{'__COVERLANE_ANALYTICS_ENABLED__':JSON.stringify(!!analyticsToken)}});
