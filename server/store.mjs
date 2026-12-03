import { mkdirSync, existsSync, readFileSync, writeFileSync, renameSync, readdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { comparePopularity } from './domain.mjs';
import { isPublished } from './classification.mjs';
import { publicCreatorPlaylists } from '../supabase/functions/_shared/catalog.mjs';

export class Store {
  constructor(directory) {
    this.directory = directory;
    this.mediaDirectory = path.join(directory, 'media');
    mkdirSync(this.mediaDirectory, { recursive: true });
    this.file = path.join(directory, 'library.json');
    this.data = existsSync(this.file) ? JSON.parse(readFileSync(this.file, 'utf8')) : { playlists: {}, jobs: {} };
    this.data.listeners ??= {};
    for (const playlist of Object.values(this.data.playlists)) playlist.tracks.sort(comparePopularity);
    for (const job of Object.values(this.data.jobs)) {
      if (['queued', 'discovering', 'importing'].includes(job.status)) {
        job.status = 'interrupted';
        job.message = 'The import service restarted. Import this profile again to resume; saved tracks are kept.';
      }
    }
    this.save();
  }
  save() {
    writeFileSync(`${this.file}.tmp`, JSON.stringify(this.data, null, 2), { mode: 0o600 });
    renameSync(`${this.file}.tmp`, this.file);
  }
  publicPlaylist(username) {
    const p = this.playlist(username);
    if (!p) return null;
    const { sync, overrides, ...profile } = p;
    const tracks = p.tracks.filter(isPublished).map(({ publication, ...track }) => track);
    return { ...profile, ...overrides, tracks, creatorPlaylists: publicCreatorPlaylists(p, tracks), monthlyListeners: this.monthlyListeners(username) };
  }
  playlists() { return Object.keys(this.data.playlists).map(username => this.publicPlaylist(username)).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)); }
  monthlyListeners(username, now = Date.now()) {
    return Object.values(this.data.listeners[username] || {}).filter(at => now - at < 30 * 86400000 && at <= now).length;
  }
  recordListener(username, listenerId, now = Date.now()) {
    const listeners = this.data.listeners[username] ??= {};
    for (const [id, at] of Object.entries(listeners)) if (now - at >= 30 * 86400000) delete listeners[id];
    listeners[listenerId] = now;
    this.save();
    return this.monthlyListeners(username, now);
  }
  playlist(username) { return Object.hasOwn(this.data.playlists, username) ? this.data.playlists[username] : undefined; }
  deleteCreator(username) {
    const profile = this.playlist(username);
    if (!profile) return;
    const media = p => [p.avatar, p.banner, p.overrides?.avatar, p.overrides?.banner, ...p.tracks.flatMap(t => [t.audio, t.video, t.artwork])].filter(Boolean);
    const files = new Set([...media(profile), ...readdirSync(this.mediaDirectory).filter(file => file.startsWith(`owner-${username}-`))]);
    // Never remove an asset still referenced by another creator.
    for (const p of Object.values(this.data.playlists)) if (p.username !== username) for (const file of media(p)) files.delete(file);
    for (const file of files) if (/^[\w.-]+\.(m4a|jpg|png|webp|mp4)$/.test(file)) rmSync(path.join(this.mediaDirectory, file), { force: true });
    delete this.data.playlists[username];
    delete this.data.listeners[username];
    for (const [id, job] of Object.entries(this.data.jobs)) if (job.username === username) delete this.data.jobs[id];
    this.save();
  }
  ensurePlaylist(username) {
    if (!Object.hasOwn(this.data.playlists, username)) this.data.playlists[username] = { username, name: username, avatar: null, tracks: [], createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), sync: { enabled: true, mode: 'auto_songs', state: 'ready', nextCheckAt: new Date(Date.now() + 3600000).toISOString() } };
    this.save();
    return this.data.playlists[username];
  }
  updateJob(id, patch) {
    Object.assign(this.data.jobs[id], patch, { updatedAt: new Date().toISOString() });
    this.save();
  }
}
