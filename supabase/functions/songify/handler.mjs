const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-creator-session, range, if-none-match', 'Access-Control-Expose-Headers': 'ETag', 'Access-Control-Allow-Methods': 'GET, HEAD, POST, OPTIONS', 'Cache-Control': 'no-store' };
import { meetsImportMinimum, withCreatorPolicy, engagementCount, publicTrack, publicCreatorPlaylists, prepareCreatorPlaylist } from '../_shared/catalog.mjs';
import { createArtworkManifest, createPlaybackManifest } from './artwork.mjs';
const filename = /^[\w.-]+\.(m4a|mp4|jpg|png|webp)$/;
const usernamePattern = /^[a-zA-Z0-9._]{1,30}$/;
const failure = (message, status = 400) => Object.assign(new Error(message), { status });
export async function hash(value) { return [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)))].map(b => b.toString(16).padStart(2, '0')).join(''); }
function secret() { return [...crypto.getRandomValues(new Uint8Array(32))].map(b => b.toString(16).padStart(2, '0')).join(''); }
export function editedProfile(profile) {
  return { ...profile, ...profile.overrides, tracks: (profile.tracks || []).map(t => ({ ...t, ...profile.trackEdits?.[t.id] })) };
}
export function publicProfile(profile) {
  profile = editedProfile(profile);
  const { overrides, trackEdits, sync, deleting, ...data } = profile;
  if (deleting || profile.reviewOnly) return null;
  const tracks = (data.tracks || []).map(t => withCreatorPolicy(t, data.username)).filter(publicTrack).map(({ publication, ...t }) => t).sort((a, b) => engagementCount(b) - engagementCount(a));
  return { ...data, ...overrides, tracks, creatorPlaylists: publicCreatorPlaylists(data, tracks) };
}
function profileFiles(p) { return [p.avatar, p.banner, p.overrides?.avatar, p.overrides?.banner, p.overrides?.playlistCover, ...(p.creatorPlaylists || []).map(x => x.cover), ...Object.values(p.trackEdits || {}).map(x => x.artwork), ...(p.tracks || []).flatMap(t => [t.audio, t.video, t.artwork])].filter(f => typeof f === 'string' && filename.test(f)); }
export function mayReadMedia(profiles, file, owner, admin = false) {
  if (!filename.test(file)) return false;
  if (admin) return true;
  return profiles.some(p => !p.deleting && (owner === p.username && (profileFiles(p).includes(file) || file.startsWith(`owner-${owner}-`)) ||
    !p.reviewOnly && ([p.avatar, p.banner, p.overrides?.avatar, p.overrides?.banner, p.overrides?.playlistCover, ...(p.creatorPlaylists || []).map(x => x.cover)].includes(file) ||
    p.tracks?.some(t => publicTrack(withCreatorPolicy(t, p.username)) && [t.audio, t.video, t.artwork, p.trackEdits?.[t.id]?.artwork].includes(file)))));
}
async function readBody(req) {
  if (req.method !== 'POST') return {};
  const reader = req.body?.getReader(); if (!reader) return {};
  const parts = []; let size = 0;
  for (;;) { const { value, done } = await reader.read(); if (done) break; size += value.length; if (size > 6 * 1024 * 1024) { await reader.cancel(); throw failure('Request too large.', 413); } parts.push(value); }
  const bytes = new Uint8Array(size); let offset = 0; for (const p of parts) { bytes.set(p, offset); offset += p.length; }
  try { const value = JSON.parse(new TextDecoder().decode(bytes)); if (!value || Array.isArray(value) || typeof value !== 'object') throw 0; return value; }
  catch { throw failure('Send a JSON object.'); }
}

// Dependencies are injected so access boundaries can be tested without a live
// project. The real repository uses service-only Postgres RPCs and private Storage.
export function createHandler({ rpc, storage, adminToken, ownerSession }) {
  const reply = (data, status = 200) => Response.json(data, { status, headers: cors });
  const artworkManifest = createArtworkManifest(storage);
  const webArtworkManifest = createArtworkManifest(storage, Date.now, 4);
  const creatorArtworkManifest = createArtworkManifest(storage, Date.now, 4);
  const playbackManifest = createPlaybackManifest(storage);
  const playlistPlaybackManifest = createPlaybackManifest(storage, Date.now, Infinity);
  return async req => {
    try {
      if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
      if (!['GET', 'HEAD', 'POST'].includes(req.method)) return reply({ error: 'Method not allowed.' }, 405);
      const url = new URL(req.url); const route = url.pathname.replace(/^\/functions\/v1\/songify|^\/songify/, '');
      if (route === '/health' && req.method === 'GET') { await rpc('health'); return reply({ ok: true, service: 'songify', hosted: true }); }
      const provided = req.headers.get('Authorization')?.replace(/^Bearer /, '') || '';
      const admin = !!adminToken && provided.length <= 256 && await hash(provided) === await hash(adminToken);
      const token = req.headers.get('X-Creator-Session') || (route.startsWith('/media/') ? url.searchParams.get('creator') : '') || '';
      const session = ownerSession ? await ownerSession(req) : token.length > 0 && token.length <= 128 ? await rpc('session', null, { hash: await hash(token) }) : null;
      const who = session?.username;
      const body = await readBody(req);
      if (req.method === 'POST' && !admin) {
        const ip = (req.headers.get('x-forwarded-for') || 'unknown').split(',').at(-1).trim().slice(0, 128);
        const claim = route === '/api/creator/claim';
        const allowed = await rpc('limit', null, { key: await hash(`${adminToken}:${claim ? 'claim' : 'write'}:${ip}`), seconds: claim ? 900 : 60, max: claim ? 10 : 90 });
        if (!allowed) throw failure('Too many requests. Please try again later.', 429);
      }
      const requireOwner = () => { if (!who || session.deleting) throw failure('Sign in with your private creator access code.', 401); return who; };
      const requireAdmin = () => { if (!admin) throw failure('Only the developer can import or provision creators.', 403); };
      const profile = async name => { const p = (await rpc('catalog', name))[0]; if (!p) throw failure('Creator not found.', 404); return p; };
      const ownerProfile = async name => { const p = await profile(name); return editedProfile(p); };
      if (route.startsWith('/media/') && ['GET', 'HEAD'].includes(req.method)) {
        const file = decodeURIComponent(route.slice(7));
        if (!filename.test(file)) throw failure('Media not found.', 404);
        const profiles = admin ? [] : await rpc('media-candidates', who || null, { file });
        if (!mayReadMedia(profiles, file, who, admin)) throw failure('Media not found.', 404);
        return new Response(null, { status: 307, headers: { ...cors, Location: await storage.sign(file, 300) } });
      }
      if (route === '/api/web-library' && req.method === 'GET') {
        // Browsing needs metadata and a few shelf covers, never prepared audio.
        // Use the same fresh publication check as native; no stale catalog cache.
        const name = url.searchParams.get('username');
        const home = !name && url.searchParams.get('view') === 'home';
        if (name !== null && !usernamePattern.test(name)) throw failure('Creator not found.', 404);
        // Instagram bio links must not read every creator before rendering one.
        const profiles = (await (name ? rpc('catalog', name) : rpc('catalog'))).map(publicProfile).filter(Boolean);
        if (name && !profiles.length) throw failure('Creator not found.', 404);
        const playlists = profiles.map(p => ({
          username: p.username, name: p.name, avatar: p.avatar, banner: p.banner, playlistName: p.playlistName, playlistCover: p.playlistCover,
          biography: p.biography, followers: p.followers, monthlyListeners: p.monthlyListeners || 0,
          tiktokFollowers: p.tiktokFollowers,
          ...(home ? { discoveryEngagement: p.tracks.reduce((n, t) => n + Math.max(0, engagementCount(t)), 0) } : {}),
          creatorPlaylists: p.creatorPlaylists || [],
          // Home already uses only the top fifteen songs per creator. Keep the
          // rest on the server until Search or the full creator page is opened.
          tracks: (home ? [...p.tracks].sort((a, b) => engagementCount(b) - engagementCount(a) || (b.publishedAt || '').localeCompare(a.publishedAt || '') || a.id.localeCompare(b.id)).slice(0, 15) : p.tracks).map(t => ({
            id: t.id, title: t.title, artwork: t.artwork, duration: t.duration,
            likeCount: t.likeCount, viewCount: t.viewCount, color: t.color,
            sourceUrl: t.sourceUrl, hasVideo: !!t.video, publishedAt: t.publishedAt,
          })),
        }));
        return reply({ playlists, ...(home ? { view: 'home' } : {}), ...(name ? { scope: name } : {}), artwork: await (name ? creatorArtworkManifest : webArtworkManifest)(profiles) });
      }
      if (route === '/api/library' && req.method === 'GET') {
        const playlists = (await rpc('catalog')).map(publicProfile).filter(Boolean);
        const revision = await hash(JSON.stringify({ playlists, jobs: [], mediaVersion: 2 }));
        const previous = /^(?:W\/)?"([a-f0-9]{64}):(\d+)"$/.exec(req.headers.get('If-None-Match') || '');
        const now = Date.now();
        // Validators carry the expiry of the artwork the caller actually has.
        // This works across Edge instances; each instance signs at a different
        // time, so hashing fresh signed URLs would always retransmit the catalog.
        if (previous?.[1] === revision && Number(previous[2]) > now + 30000 && Number(previous[2]) <= now + 300000) {
          return new Response(null, { status: 304, headers: { ...cors, ETag: previous[0] } });
        }
        const [artwork, playback] = await Promise.all([artworkManifest(playlists), playbackManifest(playlists)]);
        const data = { playlists, jobs: [], artwork, playback };
        const serialized = JSON.stringify(data);
        const etag = `"${revision}:${Math.min(artwork?.expiresAt || now + 300000, playback?.expiresAt || now + 300000)}"`;
        const headers = { ...cors, ETag: etag, 'Content-Type': 'application/json' };
        // Recheck current visibility on every request, but avoid retransmitting
        // the entire catalog when neither tracks nor prepared artwork changed.
        return new Response(serialized, { headers });
      }
      if (route.startsWith('/api/playback/') && req.method === 'GET') {
        const name = decodeURIComponent(route.slice('/api/playback/'.length));
        if (!usernamePattern.test(name)) throw failure('Creator not found.', 404);
        const p = publicProfile(await profile(name));
        if (!p) throw failure('Creator not found.', 404);
        return reply(await playlistPlaybackManifest([p]) || { expiresAt: 0, urls: {} });
      }
      if (route.startsWith('/api/playlists/') && req.method === 'GET') {
        const name = decodeURIComponent(route.slice('/api/playlists/'.length));
        const p = publicProfile(await profile(name)); if (!p) throw failure('Creator not found.', 404); return reply(p);
      }
      if (route === '/api/listens' && req.method === 'POST') {
        if (!usernamePattern.test(body.username || '') || !/^[a-zA-Z0-9-]{10,80}$/.test(body.listenerId || '') || typeof body.trackId !== 'string') throw failure('Invalid listening event.');
        const p = publicProfile(await profile(body.username)); if (!p?.tracks.some(t => t.id === body.trackId)) throw failure('Track not found.', 404);
        return reply(await rpc('listen', body.username, { trackId: body.trackId, listenerHash: await hash(`${adminToken}:${body.listenerId}`) }));
      }
      if (route === '/api/reports' && req.method === 'POST') {
        if (!usernamePattern.test(body.username || '') || typeof body.reason !== 'string' || body.reason.trim().length < 3 || body.reason.length > 2000) throw failure('Provide the creator and a short reason.');
        await rpc('report', null, { username: body.username, trackId: typeof body.trackId === 'string' ? body.trackId.slice(0, 100) : null, reason: body.reason.trim() }); return reply({ ok: true });
      }
      if (route === '/api/creator/claim' && req.method === 'POST') {
        if (typeof body.code !== 'string' || body.code.length > 128) throw failure('Invalid creator access code.', 401);
        const token = secret();
        const account = await rpc('claim', null, { inviteHash: await hash(body.code.trim()), sessionHash: await hash(token) });
        if (!account) throw failure('This access code is invalid, expired, or already used.', 401);
        return reply({ ...account, token, profile: await ownerProfile(account.username) });
      }
      if (route === '/api/creator/me' && req.method === 'GET') return reply({ ...session, profile: await ownerProfile(requireOwner()) });
      if (route === '/api/creator/logout' && req.method === 'POST') { if (!who) throw failure('Not signed in.', 401); await rpc('logout', null, { hash: await hash(token) }); return reply({ ok: true }); }
      if (route === '/api/creator/delete' && req.method === 'POST') {
        if (!who) throw failure('Sign in to delete your creator account.', 401);
        if (body.confirmUsername !== who) throw failure('Confirm your creator username.');
        const p = await rpc('delete-start', who);
        const shared = new Set((await rpc('catalog')).filter(other => other.username !== who).flatMap(profileFiles));
        const files = [...new Set([...profileFiles(p), ...await storage.list(`owner-${who}-`)])].filter(f => !shared.has(f));
        await storage.remove(files);
        await rpc('delete-finish', who); return reply({ ok: true });
      }
      if (route === '/api/creator/photo' && req.method === 'POST') {
        requireOwner();
        let bytes; try { bytes = Uint8Array.from(atob(body.base64), c => c.charCodeAt(0)); } catch { throw failure('Choose a JPEG, PNG, or WebP image.'); }
        const signature = [...bytes.slice(0, 8)].join(',');
        const ext = signature.startsWith('255,216,255') ? 'jpg' : signature === '137,80,78,71,13,10,26,10' ? 'png' : new TextDecoder().decode(bytes.slice(0, 4)) === 'RIFF' && new TextDecoder().decode(bytes.slice(8, 12)) === 'WEBP' ? 'webp' : null;
        if (!ext || bytes.length > 4 * 1024 * 1024) throw failure('Choose an image under 4 MB.');
        const file = `owner-${who}-${secret()}.${ext}`;
        await storage.put(file, bytes, `image/${ext === 'jpg' ? 'jpeg' : ext}`);
        const active = (await rpc('catalog', who))[0];
        if (!active || active.deleting) { await storage.remove([file]); throw failure('Account deletion is in progress.', 409); }
        return reply({ file });
      }
      if (route === '/api/creator/profile' && req.method === 'POST') {
        requireOwner(); const p = await profile(who);
        if (typeof body.name !== 'string' || !body.name.trim() || body.name.length > 60 || typeof body.biography !== 'string' || body.biography.length > 300) throw failure('Use a name up to 60 characters and bio up to 300.');
        const changes = { name: body.name.trim(), biography: body.biography.trim() };
        if (body.playlistName !== undefined) {
          if (typeof body.playlistName !== 'string' || !body.playlistName.trim() || body.playlistName.length > 100) throw failure('Use a playlist name between 1 and 100 characters.');
          changes.playlistName = body.playlistName.trim();
        }
        for (const key of ['avatar', 'banner', 'playlistCover']) if (body[key] !== undefined) {
          const file = body[key];
          if (file !== null && (![p.avatar, p.banner, p.overrides?.avatar, p.overrides?.banner, p.overrides?.playlistCover, ...(p.creatorPlaylists || []).map(x => x.cover)].includes(file) && !(typeof file === 'string' && filename.test(file) && file.startsWith(`owner-${who}-`)))) throw failure('Choose a photo uploaded to your own profile.');
          changes[key] = file;
        }
        await rpc('profile', who, changes); return reply(await ownerProfile(who));
      }
      if (route === '/api/creator/track-details' && req.method === 'POST') {
        requireOwner(); const p = await ownerProfile(who);
        const t = p.tracks.find(t => t.id === body.trackId && t.publication?.status !== 'deleted');
        if (!t) throw failure('Song not found.', 404);
        if (typeof body.title !== 'string' || !body.title.trim() || body.title.trim().length > 200) throw failure('Use a song name between 1 and 200 characters.');
        const changes = { trackId: t.id, title: body.title.trim() };
        if (body.artwork !== undefined) {
          if (typeof body.artwork !== 'string' || !filename.test(body.artwork) || (body.artwork !== t.artwork && !body.artwork.startsWith(`owner-${who}-`))) throw failure('Choose artwork uploaded to your own profile.');
          changes.artwork = body.artwork;
        }
        await rpc('track-details', who, changes); return reply(await ownerProfile(who));
      }
      if (route === '/api/creator/tracks' && req.method === 'POST') {
        requireOwner(); if (!['published', 'hidden', 'pending', 'deleted'].includes(body.status) || typeof body.trackId !== 'string') throw failure('Choose a valid song and publication status.');
        const track = (await profile(who)).tracks.find(t => t.id === body.trackId);
        if (!track) throw failure('Song not found.', 404);
        if (track.publication?.status === 'deleted') throw failure('This song has been removed.', 409);
        if (body.status === 'published' && !meetsImportMinimum(withCreatorPolicy(track, who))) throw failure('Songs need at least 1,000 verified likes and 20 seconds of audio to be published.');
        await rpc('track', who, { trackId: body.trackId, status: body.status }); return reply(await ownerProfile(who));
      }
      if (route === '/api/creator/playlists' && req.method === 'POST') {
        requireOwner(); const entry = prepareCreatorPlaylist(await profile(who), body, crypto.randomUUID());
        await rpc('playlists', who, entry); return reply(await ownerProfile(who));
      }
      if (route.startsWith('/api/admin/') || route === '/api/imports' || route === '/api/video-imports') {
        requireAdmin();
        if (route === '/api/admin/creators' && req.method === 'GET') return reply({ creators: await rpc('catalog') });
        if (!usernamePattern.test(body.username || '')) throw failure('Provide a creator username.');
        if (route === '/api/admin/invites') { const code = secret(); const invite = await rpc('invite', body.username, { hash: await hash(code) }); return reply({ ...invite, code }); }
        if (route === '/api/admin/revoke') { await rpc('revoke', body.username); return reply({ ok: true }); }
        if (route === '/api/admin/remove') {
          if (body.confirmUsername !== body.username) throw failure('Confirm the creator username.');
          const p = await rpc('delete-start', body.username);
          const shared = new Set((await rpc('catalog')).filter(other => other.username !== body.username).flatMap(profileFiles));
          await storage.remove([...new Set([...profileFiles(p), ...await storage.list(`owner-${body.username}-`)])].filter(f => !shared.has(f)));
          await rpc('delete-finish', body.username); return reply({ ok: true });
        }
        if (route === '/api/admin/catalog') { if (body.profile?.username !== body.username || !Array.isArray(body.profile?.tracks)) throw failure('Invalid creator catalog.'); await rpc('import', body.username, body.profile); return reply({ ok: true }); }
        if (route === '/api/admin/tracks' && ['published', 'hidden', 'pending', 'deleted'].includes(body.status)) {
          const track = (await profile(body.username)).tracks.find(t => t.id === body.trackId);
          if (!track) throw failure('Song not found.', 404);
          if (body.status === 'published' && !meetsImportMinimum(withCreatorPolicy(track, body.username))) throw failure('Songs need at least 1,000 verified likes and 20 seconds of audio.');
          await rpc('track', body.username, body); return reply(await ownerProfile(body.username));
        }
        throw failure('Run Instagram ingestion from the developer worker, then publish the synchronized catalog.', 409);
      }
      throw failure('Not found.', 404);
    } catch (error) { return reply({ error: error.status ? error.message : 'The Coverlane service could not complete this request.' }, error.status || 503); }
  };
}
