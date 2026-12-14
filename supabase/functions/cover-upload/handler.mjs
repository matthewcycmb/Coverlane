const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization,apikey,content-type', 'Access-Control-Allow-Methods': 'GET,POST,OPTIONS' } });
const fail = (message, status) => Object.assign(new Error(message), { status });
export const uploadTrackId = id => `upload-${id.replaceAll('-', '')}`;
export const readyNotification = row => ({ to: row.token, sound: 'default', channelId: 'covers', title: 'Your cover is ready 🎶',
  body: `“${row.title}” is live on Coverlane. Tap to share it to your Story.`,
  data: { type: 'cover-ready', uploadId: row.upload_id, userId: row.user_id, username: row.username, trackId: uploadTrackId(row.upload_id) } });
export function coverUploadHandler(deps) {
  return async request => {
    if (request.method === 'OPTIONS') return json({});
    try {
      const route = new URL(request.url).pathname.split('/cover-upload/')[1] || '';
      const token = request.headers.get('Authorization')?.replace(/^Bearer /, '') || '';
      if (!['GET','POST'].includes(request.method)) throw fail('Method not allowed.', 405);
      let body = {};
      if (request.method === 'POST') {
        const text = await request.text(); if (text.length > 8192) throw fail('Request too large.', 413);
        try { body = JSON.parse(text || '{}'); } catch { throw fail('Invalid request.', 400); }
        if (!body || typeof body !== 'object' || Array.isArray(body)) throw fail('Invalid request.', 400);
      }
      if (route === 'tick' || route.startsWith('worker/')) {
        if (!await deps.isWorker(token)) throw fail('Not authorized.', 401);
        if (request.method !== 'POST') throw fail('Method not allowed.', 405);
        if (route === 'tick') { await deps.maintenance(); await deps.dispatch(); return json({ ok: true }); }
        const action = route.slice(7);
        if (!['claim','publish','fail'].includes(action)) throw fail('Unknown worker action.', 404);
        const result = await deps.worker(action, body);
        if (action === 'claim' && result) return json({ ...result, ...await deps.assets(result) });
        if (action === 'publish') deps.background(deps.maintenance());
        return json(result);
      }
      const user = token && await deps.userForToken(token);
      if (!user?.id || !user.email_confirmed_at) throw fail('Sign in to your verified Coverlane account.', 401);
      if (!await deps.limit(user.id)) throw fail('Please wait a moment and try again.', 429);
      if (route === 'capabilities') return json({ uploads: deps.enabled(), push: deps.pushEnabled?.() === true });
      if (request.method === 'GET' && route !== 'list') throw fail('Method not allowed.', 405);
      if (!['list','create','complete','retry','cancel','seen','device','unregister'].includes(route)) throw fail('Upload action not found.', 404);
      if (route === 'create' && !deps.enabled()) throw fail('Cover uploads are not available yet. Please try again shortly.', 503);
      const result = await deps.user(user.id, route, body);
      if (route === 'complete' || route === 'retry') deps.background(deps.dispatch());
      return json(result);
    } catch (error) { return json({ error: error.status && error.status < 500 ? error.message : 'The upload service is temporarily unavailable. Your progress is saved; please retry.' }, error.status || 503); }
  };
}
