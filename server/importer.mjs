import { randomUUID } from 'node:crypto';
import { existsSync, statfsSync } from 'node:fs';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { InstagramBrowser } from './instagram.mjs';
import { TikTokBrowser } from './tiktok.mjs';
import { extractTrack, download, saveVideoPoster, retainVideo } from './media.mjs';
import { comparePopularity, normalizeLikeCount } from './domain.mjs';
import { classifyTrack } from './classification.mjs';
import { meetsEngagementMinimum, withCreatorPolicy, meetsDurationMinimum, importsAllReels, MINIMUM_TRACK_SECONDS, MINIMUM_REEL_LIKES } from '../supabase/functions/_shared/catalog.mjs';
import { CloudMedia } from './cloud-media.mjs';

export class Importer {
  constructor(store, { browserFactory = (id, signal, source) => source === 'tiktok' ? new TikTokBrowser(id, { signal }) : new InstagramBrowser(id, { signal }), extract = extractTrack, concurrency = 2, requestIntervalMs = 850, availableBytes = () => { const disk = statfsSync(store.directory); return disk.bavail * disk.bsize; } } = {}) {
    this.store = store;
    this.cloudMedia = new CloudMedia(store.directory);
    this.browserFactory = browserFactory;
    this.extract = extract;
    this.concurrency = Math.max(1, Math.min(3, concurrency));
    this.requestIntervalMs = requestIntervalMs;
    this.availableBytes = availableBytes;
    this.active = null;
  }
  reserveMediaSpace() {
    // Leave room for concurrent downloads, transcoding and the atomic catalog
    // write. The queue may retry once verified hosted copies free local space.
    if (this.availableBytes() < 512 * 1024 ** 2) throw Object.assign(new Error('Import paused for storage. Saved tracks are retained; free local cache space, then resume.'), { code: 'LOW_DISK_SPACE', stopImport: true });
  }
  start(username, { incremental = false, source } = {}) {
    const previous = this.store.playlist(username);
    source ||= previous?.source || 'instagram';
    if (!['instagram', 'tiktok'].includes(source)) throw new Error('Unsupported creator source.');
    if (previous && (previous.source || 'instagram') !== source) throw Object.assign(new Error('This handle already belongs to a creator from another source. Use a separate creator identity.'), { status: 409 });
    if (this.store.data.removedCreators?.[username]) throw Object.assign(new Error('This creator has been removed from Coverlane.'), { status: 409 });
    if (this.active) {
      const job = this.store.data.jobs[this.active.id];
      if (job.username === username) return job;
      const error = new Error('Another profile is importing. Wait for it to finish or cancel it first.');
      error.status = 409;
      throw error;
    }
    const id = randomUUID();
    const job = { id, username, source, incremental, status: 'queued', discovered: 0, processed: 0, imported: 0, existing: 0, skipped: 0, failed: [], message: `Opening ${source === 'tiktok' ? 'TikTok' : 'Instagram'}…`, createdAt: new Date().toISOString() };
    this.store.data.jobs[id] = job;
    this.store.save();
    const controller = new AbortController();
    this.active = { id, controller };
    this.completion = this.perform(job, controller.signal).finally(() => { this.active = null; });
    return job;
  }
  startVideos(username) {
    if (this.active) { const error = new Error('An import is already running. Please wait for it to finish.'); error.status = 409; throw error; }
    const playlist = this.store.playlist(username);
    if (!playlist) { const error = new Error('Import this creator first.'); error.status = 404; throw error; }
    const id = randomUUID();
    const job = { id, username, source: playlist.source || 'instagram', kind: 'video', status: 'queued', discovered: playlist.tracks.length, processed: 0, imported: 0, existing: 0, failed: [], message: 'Preparing video covers…', createdAt: new Date().toISOString() };
    this.store.data.jobs[id] = job; this.store.save();
    const controller = new AbortController(); this.active = { id, controller };
    this.completion = this.performVideos(job, controller.signal).finally(() => { this.active = null; });
    return job;
  }
  async performVideos(job, signal) {
    const browser = this.browserFactory(`songify-video-${job.id}`, signal, job.source);
    const update = patch => this.store.updateJob(job.id, patch);
    try {
      const playlist = this.store.playlist(job.username);
      if (job.source === 'tiktok') await browser.discover(job.username);
      else await browser.command('navigate', { url: `https://www.instagram.com/${job.username}/`, newTab: true, group_title: 'Coverlane · Video covers' });
      await delay(1500, undefined, { signal });
      update({ status: 'importing' });
      for (const track of playlist.tracks) {
        signal.throwIfAborted();
        try {
          if (track.video && (existsSync(path.join(this.store.mediaDirectory, track.video)) || this.cloudMedia.has(track.video))) job.existing++;
          else {
            const media = await browser.media(job.username, track.id);
            this.reserveMediaSpace();
            track.video = await retainVideo(media, this.store.mediaDirectory, signal);
            job.imported++;
            await delay(850, undefined, { signal });
          }
          if (track.artworkSource !== 'video-frame-v1' || !track.artwork || !existsSync(path.join(this.store.mediaDirectory, track.artwork))) {
            track.artwork = await saveVideoPoster(await this.cloudMedia.local(track.video, signal), `${job.username}-${track.id}`, this.store.mediaDirectory, track.duration, signal);
            track.artworkSource = 'video-frame-v1';
          }
        } catch (error) {
          if (signal.aborted || error.stopImport) throw error;
          job.failed.push({ code: track.id, reason: error.message });
        }
        update({ processed: job.processed + 1, message: `${job.processed + 1} of ${job.discovered} video covers checked` });
      }
      update({ status: job.failed.length ? 'partial' : 'complete', message: `${job.imported} video covers saved · ${job.existing} already saved` });
    } catch (error) { update({ status: signal.aborted ? 'cancelled' : 'partial', message: error.message, needsStorage: error.code === 'LOW_DISK_SPACE' }); }
    finally { await browser.close(); }
  }
  cancel(id) {
    if (this.active?.id === id) this.active.controller.abort(new Error('Import cancelled. Tracks already imported are saved.'));
  }
  async perform(job, signal) {
    const browser = this.browserFactory(`songify-${job.id}`, signal, job.source);
    const update = patch => this.store.updateJob(job.id, patch);
    try {
      update({ status: 'discovering', message: 'Finding the creator’s public videos…' });
      const savedCodes = this.store.playlist(job.username)?.tracks.filter(track => track.audio && (existsSync(path.join(this.store.mediaDirectory, track.audio)) || this.cloudMedia.has(track.audio))).map(track => track.id) || [];
      const found = await browser.discover(job.username, count => update({ discovered: count, message: `Found ${count} Reels. Checking for more…` }), { incremental: job.incremental, savedCodes, minimumLikes: job.username === '_bloodydrums_' || importsAllReels(job.username) ? 0 : MINIMUM_REEL_LIKES });
      const playlist = this.store.ensurePlaylist(job.username);
      Object.assign(playlist, found.profile || {});
      playlist.source = job.source || 'instagram';
      playlist.name = found.name || playlist.name;
      playlist.importPolicy = { minimumLikes: job.username === '_bloodydrums_' || importsAllReels(job.username) ? 0 : MINIMUM_REEL_LIKES, minimumSeconds: importsAllReels(job.username) ? 0 : MINIMUM_TRACK_SECONDS, rankingMetric: job.username === '_bloodydrums_' ? 'views' : 'likes' };
      if (!playlist.avatar && found.avatar) {
        try { const file = `${job.username}-avatar.jpg`; await download(found.avatar, path.join(this.store.mediaDirectory, file), signal, 5 * 1024 * 1024); playlist.avatar = file; }
        catch { signal.throwIfAborted(); }
      }
      update({ status: 'importing', discovered: found.codes.length, message: 'Turning Reels into tracks…', discoveryComplete: found.complete });
      let mediaRequest = Promise.resolve();
      let fatalError;
      // Pace Instagram metadata calls on one lane; overlap only slow media work.
      const readMedia = code => {
        const request = mediaRequest.then(() => {
          signal.throwIfAborted();
          if (fatalError) throw fatalError;
          return browser.media(job.username, code);
        });
        mediaRequest = request.catch(() => {}).then(() => delay(this.requestIntervalMs, undefined, { signal }));
        void mediaRequest.catch(() => {});
        return request;
      };
      const processCode = async code => {
        signal.throwIfAborted();
        const previous = playlist.tracks.find(track => track.id === code);
        if (previous?.publication?.status === 'deleted') { update({ skipped: job.skipped + 1, processed: job.processed + 1 }); return; }
        const existing = previous?.audio && (existsSync(path.join(this.store.mediaDirectory, previous.audio)) || this.cloudMedia.has(previous.audio)) ? previous : undefined;
        if (existing) {
          try {
            existing.likeCount = Object.hasOwn(found.likeCounts || {}, code)
              ? normalizeLikeCount(found.likeCounts[code])
              : (await readMedia(code)).likeCount ?? null;
            if (Object.hasOwn(found.viewCounts || {}, code)) existing.viewCount = found.viewCounts[code];
            existing.likesCheckedAt = new Date().toISOString();
          } catch (error) {
            if (signal.aborted || error.stopImport) throw error;
            job.failed.push({ code, reason: `Could not refresh likes: ${error.message}` });
          }
          if (existing.video && (existing.artworkSource !== 'video-frame-v1' || !existing.artwork || !existsSync(path.join(this.store.mediaDirectory, existing.artwork)))) {
            try {
              existing.artwork = await saveVideoPoster(await this.cloudMedia.local(existing.video, signal), `${job.username}-${code}`, this.store.mediaDirectory, existing.duration, signal);
              existing.artworkSource = 'video-frame-v1';
            } catch { signal.throwIfAborted(); }
          }
          update({ existing: job.existing + 1, processed: job.processed + 1 });
          return;
        }
        try {
          // Check discovery metadata before even requesting/downloading the Reel.
          if (Object.hasOwn(found.likeCounts || {}, code) && !meetsEngagementMinimum(withCreatorPolicy({ likeCount: normalizeLikeCount(found.likeCounts[code]) },job.username))) {
            update({ skipped: job.skipped + 1, processed: job.processed + 1 }); return;
          }
          const media = await readMedia(code);
          const likeCount = Object.hasOwn(found.likeCounts || {}, code) ? normalizeLikeCount(found.likeCounts[code]) : normalizeLikeCount(media.likeCount);
          if (!meetsEngagementMinimum(withCreatorPolicy({ likeCount },job.username))) { update({ skipped: job.skipped + 1, processed: job.processed + 1 }); return; }
          if (Number.isFinite(media.duration) && media.duration > 0 && !meetsDurationMinimum(withCreatorPolicy(media, job.username))) { update({ skipped: job.skipped + 1, processed: job.processed + 1 }); return; }
          media.artworkUrl = found.artwork?.[code];
          this.reserveMediaSpace();
          update({ message: `Importing ${job.processed + 1} of ${job.discovered} · ${media.title}` });
          let track = await this.extract(media, this.store.mediaDirectory, signal, browser.download ? { downloadVideo: browser.download.bind(browser) } : undefined);
          track = withCreatorPolicy({ ...track, viewCount: found.viewCounts?.[code] ?? media.viewCount }, job.username);
          if (!meetsDurationMinimum(track)) { update({ skipped: job.skipped + 1, processed: job.processed + 1 }); return; }
          track.likeCount = likeCount;
          // Recovering a deleted/corrupt media file must not undo an owner's hide
          // or approval decision for the same Reel.
          track.publication = classifyTrack({ ...track, publication: previous?.publication, caption: media.caption, duration: track.duration }, playlist.sync?.mode || 'auto_songs');
          track.likeCount = likeCount;
          track.likesCheckedAt = new Date().toISOString();
          playlist.name = media.artist.name;
          if (!playlist.avatar && media.artist.avatarUrl) {
            try {
              const name = `${job.username}-avatar.jpg`;
              await download(media.artist.avatarUrl, path.join(this.store.mediaDirectory, name), signal, 5 * 1024 * 1024);
              playlist.avatar = name;
            } catch { signal.throwIfAborted(); }
          }
          playlist.tracks = [...playlist.tracks.filter(old => old.id !== code), track].sort(comparePopularity);
          playlist.updatedAt = new Date().toISOString();
          update({ imported: job.imported + 1, processed: job.processed + 1 });
        } catch (error) {
          if (signal.aborted || error.stopImport) throw error;
          job.failed.push({ code, reason: error.message });
          update({ processed: job.processed + 1 });
        }
      };
      let cursor = 0;
      await Promise.all(Array.from({ length: this.concurrency }, async () => {
        while (!fatalError && cursor < found.codes.length) {
          const code = found.codes[cursor++];
          try { await processCode(code); } catch (error) { fatalError ??= error; }
        }
      }));
      if (fatalError) throw fatalError;
      playlist.tracks.sort(comparePopularity);
      playlist.updatedAt = new Date().toISOString();
      update({ status: job.failed.length || !found.complete ? 'partial' : 'complete',
        message: `${job.imported} new tracks saved${job.existing ? ` · ${job.existing} already in your playlist` : ''}${job.skipped ? ` · ${job.skipped} below 1,000 likes / 20 seconds or removed` : ''}${job.failed.length ? ` · ${job.failed.length} unavailable` : ''}.${found.note ? ` ${found.note}` : ''}` });
    } catch (error) {
      update({ status: signal.aborted ? 'cancelled' : job.imported + job.existing > 0 ? 'partial' : 'failed', message: error.message, needsStorage: error.code === 'LOW_DISK_SPACE', needsBrowserAttention: !!error.stopImport && error.code !== 'LOW_DISK_SPACE' });
    } finally { await browser.close(); }
  }
}
