import { setTimeout as delay } from 'node:timers/promises';
import { assertMediaUrl, normalizeLikeCount, parseProfile, trackTitle } from './domain.mjs';

export const REEL_ACTOR = 'apify~instagram-reel-scraper';
export const MINIMUM_LIKES = 1000;

// The provider may return an error as a dataset row, including on a successful run.
// Never turn it into an empty/successful profile scan.
export function normalizePublicReel(item, username) {
  username = parseProfile(username);
  if (item?.error || item?.errorDescription) throw new Error('Public Instagram discovery returned an error.');
  const code = String(item?.shortCode || '');
  if (!/^[\w-]{5,20}$/.test(code)) throw new Error('Public discovery returned an invalid Reel identifier.');
  const owners = [item.ownerUsername, ...(item.coauthorProducers || []).map(a => a.username)].filter(Boolean);
  if (!owners.some(name => String(name).toLowerCase() === username)) throw new Error('Public discovery returned a Reel belonging to another creator.');
  if (item.isPrivate === true || item.ownerIsPrivate === true) throw new Error('Private Reels cannot be imported.');
  if (item.type && !['Video', 'Reel'].includes(item.type)) throw new Error('Public discovery returned a non-video post.');
  const timestamp = Date.parse(item.timestamp);
  if (!Number.isFinite(timestamp)) throw new Error('Public discovery returned an invalid publication date.');
  const sourceMuted = item.musicInfo?.should_mute_audio === true;
  const videoUrl = item.videoUrl && !sourceMuted ? assertMediaUrl(item.videoUrl) : null;
  const audioUrl = item.audioUrl && !sourceMuted ? assertMediaUrl(item.audioUrl) : null;
  return {
    code, title: trackTitle(item.caption, code), caption: String(item.caption || '').slice(0, 4000),
    likeCount: normalizeLikeCount(item.likesCount, item.likeAndViewCountsDisabled === true),
    publishedAt: new Date(timestamp).toISOString(), sourceUrl: `https://www.instagram.com/reel/${code}/`,
    videoUrl, audioUrl, viewCount: Number.isSafeInteger(item.videoPlayCount ?? item.videoViewCount) ? (item.videoPlayCount ?? item.videoViewCount) : null, duration: Number(item.videoDuration) || 0,
    artist: { username, name: String(item.ownerFullName || username).slice(0, 100) },
  };
}

export function nextCandidateCheck(publishedAt, failures = 0, now = Date.now()) {
  const age = Math.max(0, now - (Date.parse(publishedAt) || now));
  const base = age < 7 * 86400000 ? 6 * 3600000 : age < 30 * 86400000 ? 86400000 : 7 * 86400000;
  return new Date(now + Math.min(base * 2 ** Math.min(failures, 6), 7 * 86400000)).toISOString();
}

export class PublicReelProvider {
  constructor({ token, fetcher = fetch, sleep = delay, onStarted = async () => {} }) {
    if (!token) throw new Error('The public-profile provider is not configured.');
    this.token = token; this.fetcher = fetcher; this.sleep = sleep; this.onStarted = onStarted;
  }
  async api(route, options = {}) {
    const { responseType, ...request } = options;
    const response = await this.fetcher(`https://api.apify.com/v2/${route}`, {
      ...request, headers: { Authorization: `Bearer ${this.token}`, 'Content-Type': 'application/json' },
      signal: options.signal || AbortSignal.timeout(45000),
    });
    if (!response.ok) throw new Error(`Public-profile provider request failed (${response.status}).`);
    return responseType === 'text' ? response.text() : response.json();
  }
  async scrape({ username, since, limit = 100, codes, maxCharge = 0.1, signal, runId, probe = false, attemptStartedAt }) {
    username = parseProfile(username);
    if (codes && (!codes.length || codes.length > 25 || codes.some(c => !/^[\w-]{5,20}$/.test(c)))) throw new Error('Invalid Reel recheck batch.');
    if (!Number.isInteger(limit) || limit < 1 || limit > 5000) throw new Error('Invalid discovery limit.');
    const input = {
      username: codes ? codes.map(code => `https://www.instagram.com/reel/${code}/`) : [`https://www.instagram.com/${username}/`],
      resultsLimit: probe ? 1 : limit, skipPinnedPosts: probe, skipTrialReels: false,
      includeSharesCount: false, includeTranscript: false, includeDownloadedVideo: false,
      ...(!codes && since && !probe ? { onlyPostsNewerThan: new Date(since).toISOString() } : {}),
    };
    let run = runId ? (await this.api(`actor-runs/${runId}`, { signal })).data
      : (await this.api(`acts/${REEL_ACTOR}/runs?timeout=600&memory=1024&maxTotalChargeUsd=${maxCharge}&forcePermissionLevel=LIMITED_PERMISSIONS`, { method: 'POST', body: JSON.stringify(input), signal })).data;
    await this.onStarted(run.id);
    // The durable run ID is saved before polling. An interrupted worker can resume it.
    for (let attempts = 0; !['SUCCEEDED', 'FAILED', 'TIMED-OUT', 'ABORTED'].includes(run.status); attempts++) {
      if (attempts >= 125) throw new Error('Public-profile discovery is still running; it will be resumed.');
      await this.sleep(5000, undefined, { signal });
      run = (await this.api(`actor-runs/${run.id}`, { signal })).data;
    }
    const terminalError = error => Object.assign(error, {
      providerRunTerminal: true,
      ...(Number.isFinite(run.usageTotalUsd) ? { providerCost: run.usageTotalUsd } : {}),
    });
    if (run.status !== 'SUCCEEDED') throw terminalError(new Error(`Public-profile discovery ${run.status.toLowerCase()}.`));
    const items = await this.api(`datasets/${run.defaultDatasetId}/items?clean=true&limit=${codes ? codes.length + 1 : limit + 1}`, { signal });
    if (!Array.isArray(items)) throw terminalError(new Error('Public discovery returned an invalid dataset.'));
    // The service conflates a date-filtered empty result with a private profile.
    // Request a separately budgeted latest-Reel probe; don't assume either case.
    if (!codes && since && !probe && (items.length === 0 || (items.length === 1 && items[0].error === 'no_items'))) {
      return { reels: [], complete: false, emptyOrPrivate: true, runId: run.id, cost: Number(run.usageTotalUsd ?? 0) };
    }
    let reels;
    try { reels = items.map(item => normalizePublicReel(item, username)); }
    catch (error) { throw terminalError(error); }
    const unique = [...new Map(reels.map(reel => [reel.code, reel])).values()];
    if (codes && unique.some(reel => !codes.includes(reel.code))) throw terminalError(new Error('The recheck returned an unrequested Reel.'));
    // Billing totals can lag the terminal run response, and this Actor replaces
    // its budget-stop message with "Scraper finished". Its finalized log still
    // records the stop. Never advance discovery using the optimistic response.
    let runLog = await this.api(`logs/${run.id}`, { signal, responseType: 'text' });
    if (attemptStartedAt) {
      const after=Date.parse(attemptStartedAt);
      if(!runId||!Number.isFinite(after)||after>Date.now()) throw new Error('Invalid resumed provider attempt.');
      let include=false;
      runLog=runLog.split(/\r?\n/).filter(line=>{const at=Date.parse(line.slice(0,24));if(Number.isFinite(at))include=at>=after;return include;}).join('\n');
      if(!runLog.trim()) throw new Error('Resumed provider logs are not yet available.');
    }
    // Cost caps, result caps and missing individual results cannot advance discovery.
    const capped = /maximum.*(charge|cost)|max.*total.*charge|charge.*limit|budget/i.test(run.statusMessage || '')
      || /reached max(?:imum)? data limit|maximum.*(?:charge|cost).*reached|charg(?:e|ing).*limit.*reached/i.test(runLog)
      || Number(run.usageTotalUsd ?? 0) + 0.0026 >= maxCharge
      || Number((run.statusMessage || '').match(/(\d+) failed(?: requests)?\b/i)?.[1] || 0) > 0;
    const complete = !capped && (probe
      ? unique.length === 1 && Date.parse(unique[0].publishedAt) < Date.parse(since)
      : codes ? codes.every(code => unique.some(r => r.code === code)) : items.length < limit);
    return { reels: unique, complete, runId: run.id, cost: Number(run.usageTotalUsd ?? 0), statusMessage: run.statusMessage };
  }
}
