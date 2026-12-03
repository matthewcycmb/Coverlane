// Capture the account token once for the whole outbox flush. A fast sign-out /
// sign-in must never upload the previous account's events using the new token.
export function tasteTransport(base: string, apiKey: string, accessToken: string, send: typeof fetch = fetch) {
  return async (name: 'cl_taste_update' | 'cl_record_listens', body: object) => {
    const response = await send(`${base}/rest/v1/rpc/${name}`, {
      method: 'POST', headers: { apikey: apiKey, Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body), signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) throw new Error('Music preferences could not synchronize.');
    const text = await response.text(); return text ? JSON.parse(text) : null;
  };
}
