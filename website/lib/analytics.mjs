import { PostHog } from 'posthog-node';
let client;
// Server failures are operational events, not page visits or listener identities.
export async function catalogFailure(route) {
  if (process.env.VERCEL_ENV !== 'production' || !process.env.POSTHOG_PROJECT_TOKEN) return;
  try {
    if (!client) {
      client = new PostHog(process.env.POSTHOG_PROJECT_TOKEN, { host: process.env.POSTHOG_HOST || 'https://us.i.posthog.com', flushAt: 1, flushInterval: 0, requestTimeout: 1500, fetchRetryCount: 0, disableGeoip: true });
      client.on('error', () => {});
    }
    client.capture({ distinctId: 'coverlane-web-server', event: 'website_catalog_failed', properties: { route, app: 'coverlane_web', environment: 'production', $process_person_profile: false } });
    let timer;
    try { await Promise.race([client.flush(), new Promise(resolve => { timer = setTimeout(resolve, 1800); })]); }
    finally { clearTimeout(timer); }
  } catch { /* Telemetry must never change the HTTP response. */ }
}
