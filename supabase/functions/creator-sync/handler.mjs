import { meetsDurationMinimum, withCreatorPolicy } from '../_shared/catalog.mjs';
const ACTIONS = new Set(['health', 'claim', 'heartbeat', 'reserve', 'provider-started', 'observe', 'job-complete', 'ready', 'upload', 'publish', 'candidate-failed', 'duration-excluded', 'finish', 'failed']);
const reply = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } });
async function sameSecret(actual, expected) {
  if (!expected || expected.length < 32 || !actual || actual.length > 256) return false;
  const hash = async text => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
  const [a, b] = await Promise.all([hash(actual), hash(expected)]);
  let diff = 0; for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i]; return diff === 0;
}

export function createSyncHandler({ token, rpc, signUpload }) {
  return async request => {
    if (request.method !== 'POST') return reply({ error: 'Method not allowed' }, 405);
    if (!await sameSecret(request.headers.get('Authorization')?.replace(/^Bearer /, ''), token)) return reply({ error: 'Unauthorized' }, 401);
    try {
      if (Number(request.headers.get('content-length') || 0) > 500000) return reply({ error: 'Request too large' }, 413);
      const text = await request.text(); if (text.length > 500000) return reply({ error: 'Request too large' }, 413);
      const { action, ...payload } = JSON.parse(text);
      if (!ACTIONS.has(action)) return reply({ error: 'Invalid action' }, 400);
      if (payload.username && !/^[a-z0-9_][a-z0-9_.]{0,29}$/.test(payload.username)) return reply({ error: 'Invalid creator' }, 400);
      if (!['claim','health'].includes(action) && (!payload.username || !/^[0-9a-f-]{36}$/i.test(payload.lease || ''))) return reply({ error: 'Invalid lease' }, 400);
      if (action === 'observe' && (!Array.isArray(payload.reels) || payload.reels.length > 50)) return reply({ error: 'Invalid batch' }, 400);
      if (action === 'publish') {
        const track = payload.track;
        if (!track || !meetsDurationMinimum(withCreatorPolicy(track, payload.username)) || track.duration > 14400 || !Number.isSafeInteger(track.bytes) || track.bytes <= 0) return reply({ error: 'Invalid media' }, 400);
        // The database supplies ownership, URLs, filenames, likes and publication state.
        payload.track = { id: payload.code, duration: track.duration, bytes: track.bytes,
          color: /^#[\da-f]{6}$/i.test(track.color || '') ? track.color : '#4a4646', artworkSource: 'video-frame-v1' };
      }
      if (action === 'upload') {
        const files = await rpc('asset-plan', payload);
        const uploads = {};
        for (const [kind, file] of Object.entries(files)) uploads[kind] = { file, url: await signUpload(file) };
        return reply(uploads);
      }
      return reply(await rpc(action, payload));
    } catch (error) {
      // Never return provider URLs, credentials or database query strings.
      const message = String(error.message || 'Sync request failed');
      const known = /lease|removed|unavailable|eligible|hidden|disabled|budget|uploaded|Invalid|incomplete|charge|job|run does not match/i.test(message);
      return reply({ error: known ? message.slice(0, 250) : 'Sync request failed' }, known ? 409 : 500);
    }
  };
}
