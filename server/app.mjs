import express from 'express';
import cors from 'cors';
import { randomBytes, randomUUID } from 'node:crypto';
import { writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { parseProfile, parseImportProfile } from './domain.mjs';
import { Accounts, secretMatches } from './accounts.mjs';
import { isPublished } from './classification.mjs';
import { meetsImportMinimum, withCreatorPolicy, prepareCreatorPlaylist, applyCreatorPlaylist } from '../supabase/functions/_shared/catalog.mjs';
import { CloudMedia } from './cloud-media.mjs';

export function createApp(store, importer, token, { adminToken = process.env.SONGIFY_ADMIN_TOKEN, accounts = new Accounts(store.directory), cloudMedia = new CloudMedia(store.directory) } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.use(cors({ origin: true, methods: ['GET', 'POST'], allowedHeaders: ['Content-Type', 'Authorization', 'X-Creator-Session'], exposedHeaders: ['Content-Length', 'Content-Range', 'Accept-Ranges'] }));
  app.get('/health', (req, res) => res.json({ ok: true, service: 'songify' }));
  app.use((req, res, next) => {
    const provided = req.headers.authorization?.replace(/^Bearer /, '') || (req.path.startsWith('/media/') ? req.query.token : '');
    req.isAdmin = secretMatches(provided, adminToken);
    if (!req.isAdmin && !secretMatches(provided, token)) return res.status(401).json({ error: 'This app is not paired with the Coverlane service.' });
    req.creatorToken = req.get('X-Creator-Session') || (req.path.startsWith('/media/') ? req.query.creator : '');
    req.creator = accounts.session(req.creatorToken);
    next();
  });
  app.use(express.json({ limit: '6mb' }));
  const admin = (req, res, next) => req.isAdmin ? next() : res.status(403).json({ error: 'Only the developer can import or provision creators.' });
  const owner = (req, res, next) => req.creator ? next() : res.status(401).json({ error: 'Sign in with your private creator access code.' });
  const profileForOwner = username => {
    const p = store.playlist(username);
    return p ? { ...p, ...p.overrides, monthlyListeners: store.monthlyListeners(username) } : null;
  };
  app.use('/media', async (req, res, next) => {
    const file = req.path.slice(1);
    if (!/^[\w.-]+\.(m4a|jpg|png|webp|mp4)$/.test(file)) return res.sendStatus(404);
    const allowed = req.isAdmin || req.creator && file.startsWith(`owner-${req.creator.username}-`) || Object.values(store.data.playlists).some(p => [p.avatar, p.banner, p.overrides?.avatar, p.overrides?.banner].includes(file) || p.tracks.some(t => (isPublished(t) || req.creator?.username === p.username) && [t.audio, t.video, t.artwork].includes(file)));
    if (!allowed) return res.sendStatus(404);
    if (!existsSync(path.join(store.mediaDirectory, file)) && cloudMedia.has(file)) return cloudMedia.serve(file, req, res);
    next();
  }, express.static(store.mediaDirectory, { dotfiles: 'deny', index: false, maxAge: '1h' }));
  app.get('/api/library', (req, res) => res.json({ playlists: store.playlists(), jobs: req.isAdmin ? Object.values(store.data.jobs).slice(-15).reverse() : [] }));
  app.get('/api/playlists/:username', (req, res) => {
    const playlist = store.publicPlaylist(req.params.username);
    if (!playlist) return res.status(404).json({ error: 'This creator is not available yet.' });
    res.json(playlist);
  });
  app.post('/api/listens', (req, res) => {
    const { username, trackId, listenerId } = req.body || {};
    if (typeof username !== 'string' || !/^[a-zA-Z0-9._]{1,30}$/.test(username) || typeof listenerId !== 'string' || !/^[a-zA-Z0-9-]{10,80}$/.test(listenerId) || typeof trackId !== 'string') return res.status(400).json({ error: 'Invalid listening event.' });
    const playlist = store.publicPlaylist(username);
    if (!playlist?.tracks.some(t => t.id === trackId)) return res.status(404).json({ error: 'Track not found.' });
    res.json({ monthlyListeners: store.recordListener(username, listenerId) });
  });
  app.post('/api/imports', admin, (req, res, next) => {
    try { const { username, source } = parseImportProfile(req.body?.profile); res.status(202).json(importer.start(username, { source })); }
    catch (error) { error.status ??= 400; next(error); }
  });
  app.post('/api/video-imports', admin, (req, res, next) => {
    try { res.status(202).json(importer.startVideos(parseImportProfile(req.body?.profile).username)); }
    catch (error) { error.status ??= 400; next(error); }
  });
  app.get('/api/imports/:id', admin, (req, res) => {
    const job = Object.hasOwn(store.data.jobs, req.params.id) && store.data.jobs[req.params.id];
    if (!job) return res.status(404).json({ error: 'Import not found.' });
    res.json(job);
  });
  app.post('/api/imports/:id/cancel', admin, (req, res) => { importer.cancel(req.params.id); res.json({ ok: true }); });
  app.get('/api/admin/creators', admin, (req, res) => res.json({ creators: Object.keys(store.data.playlists).map(profileForOwner) }));
  app.post('/api/admin/invites', admin, (req, res, next) => {
    try {
      const username = parseProfile(req.body?.username);
      if (!store.playlist(username)) return res.status(404).json({ error: 'Prepare this creator profile first.' });
      res.json(accounts.invite(username));
    } catch (error) { error.status ??= 400; next(error); }
  });
  app.post('/api/admin/revoke', admin, (req, res) => { accounts.revoke(String(req.body?.username)); res.json({ ok: true }); });
  app.post('/api/admin/remove', admin, async (req, res) => {
    const username = parseProfile(req.body?.username);
    if (req.body?.confirmUsername !== username) return res.status(400).json({ error: 'Confirm the creator username.' });
    if (importer.active && store.data.jobs[importer.active.id]?.username === username) { importer.cancel(importer.active.id); await importer.completion; }
    // Keep an operator removal marker so the publisher removes the hosted page too.
    store.data.removedCreators ??= {};
    store.data.removedCreators[username] = new Date().toISOString();
    store.deleteCreator(username); accounts.revoke(username); store.save(); res.json({ ok: true });
  });
  const attempts = new Map();
  app.post('/api/creator/claim', (req, res, next) => {
    const now = Date.now();
    for (const [ip, entry] of attempts) if (entry.until <= now) attempts.delete(ip);
    const limit = attempts.get(req.ip) || { count: 0, until: now + 15 * 60000 };
    if (++limit.count > 10) return res.status(429).json({ error: 'Too many attempts. Try again in 15 minutes.' });
    attempts.set(req.ip, limit);
    try { const session = accounts.claim(req.body?.code); res.json({ ...session, profile: profileForOwner(session.username) }); }
    catch (error) { next(error); }
  });
  app.get('/api/creator/me', owner, (req, res) => res.json({ username: req.creator.username, expiresAt: req.creator.expiresAt, profile: profileForOwner(req.creator.username) }));
  app.post('/api/creator/logout', owner, (req, res) => { accounts.logout(req.creatorToken); res.json({ ok: true }); });
  app.post('/api/creator/delete', owner, async (req, res) => {
    const username = req.creator.username;
    if (req.body?.confirmUsername !== username) return res.status(400).json({ error: 'Confirm your creator username to delete this account.' });
    // Finish cancellation before removing data so an in-flight import cannot
    // recreate the account's media or profile after deletion has returned.
    const job = importer.active && store.data.jobs[importer.active.id];
    if (job?.username === username) {
      importer.cancel(importer.active.id);
      await importer.completion;
    }
    store.deleteCreator(username);
    accounts.revoke(username);
    res.json({ ok: true });
  });
  app.post('/api/creator/profile', owner, (req, res) => {
    const p = store.playlist(req.creator.username);
    const { name, biography, avatar, banner, playlistName } = req.body || {};
    if (!p || typeof name !== 'string' || !name.trim() || name.length > 60 || typeof biography !== 'string' || biography.length > 300) return res.status(400).json({ error: 'Use a name up to 60 characters and bio up to 300 characters.' });
    if (playlistName !== undefined && (typeof playlistName !== 'string' || !playlistName.trim() || playlistName.length > 100)) return res.status(400).json({ error: 'Use a playlist name between 1 and 100 characters.' });
    const ownsPhoto = file => file === undefined || file === null || [p.avatar, p.banner, p.overrides?.avatar, p.overrides?.banner].includes(file) || typeof file === 'string' && file.startsWith(`owner-${p.username}-`) && /^[\w.-]+\.(jpg|png|webp)$/.test(file);
    if (!ownsPhoto(avatar) || !ownsPhoto(banner)) return res.status(400).json({ error: 'Choose a photo uploaded to your own profile.' });
    p.overrides = { ...p.overrides, name: name.trim(), biography: biography.trim(), ...(playlistName !== undefined ? { playlistName: playlistName.trim() } : {}), ...(avatar !== undefined ? { avatar } : {}), ...(banner !== undefined ? { banner } : {}) };
    p.updatedAt = new Date().toISOString(); store.save(); res.json(profileForOwner(p.username));
  });
  app.post('/api/creator/photo', owner, (req, res) => {
    const bytes = typeof req.body?.base64 === 'string' ? Buffer.from(req.body.base64, 'base64') : Buffer.alloc(0);
    const ext = bytes.subarray(0, 3).equals(Buffer.from([255, 216, 255])) ? 'jpg' : bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) ? 'png' : bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP' ? 'webp' : null;
    if (!ext || bytes.length > 4 * 1024 * 1024) return res.status(400).json({ error: 'Choose a JPEG, PNG, or WebP photo under 4 MB.' });
    const file = `owner-${req.creator.username}-${randomBytes(12).toString('hex')}.${ext}`;
    writeFileSync(path.join(store.mediaDirectory, file), bytes, { mode: 0o600 }); res.json({ file });
  });
  app.post('/api/creator/playlists', owner, (req, res, next) => {
    try {
      const p = store.playlist(req.creator.username);
      if (!p) return res.status(404).json({ error: 'Creator not found.' });
      const entry = prepareCreatorPlaylist(p, req.body || {}, randomUUID());
      p.creatorPlaylists = applyCreatorPlaylist(p, entry); p.updatedAt = new Date().toISOString();
      store.save(); res.json(profileForOwner(p.username));
    } catch (error) { next(error); }
  });
  function manageTrack(req, res) {
    const username = req.isAdmin ? req.body?.username : req.creator.username;
    const p = store.playlist(username); const track = p?.tracks.find(t => t.id === req.body?.trackId);
    if (!track) return res.status(404).json({ error: 'Song not found in your creator profile.' });
    if (!['published', 'hidden', 'pending', 'deleted'].includes(req.body?.status)) return res.status(400).json({ error: 'Choose a valid song status.' });
    if (req.body.status === 'published' && !meetsImportMinimum(withCreatorPolicy(track, username))) return res.status(400).json({ error: 'This song does not meet the profile’s duration or engagement requirements.' });
    if (track.publication?.status === 'deleted') return res.status(409).json({ error: 'This song has been removed.' });
    track.publication = { ...track.publication, status: req.body.status, reviewedAt: new Date().toISOString(), reviewedBy: req.isAdmin ? 'developer' : username };
    p.updatedAt = new Date().toISOString(); store.save(); res.json(profileForOwner(username));
  }
  app.post('/api/creator/tracks', owner, manageTrack);
  app.post('/api/admin/tracks', admin, manageTrack);
  app.post('/api/admin/sync', admin, (req, res) => {
    const p = store.playlist(req.body?.username);
    if (!p) return res.status(404).json({ error: 'Creator not found.' });
    p.sync = { ...p.sync, enabled: req.body.enabled !== false, mode: req.body.mode === 'review' ? 'review' : 'auto_songs', nextCheckAt: new Date().toISOString() };
    store.save(); res.json(p.sync);
  });
  app.use((error, req, res, next) => { res.status(error.status || 500).json({ error: error.status ? error.message : 'The Coverlane service could not complete this request.' }); });
  return app;
}
