export const HOSTED_API_URL = 'https://ouofneypzbgrshoeaofx.supabase.co/functions/v1/songify';

export function apiBaseURL({ configured, platform, development, hostname, port = '8787' }: {
  configured?: string; platform: string; development: boolean; hostname: string; port?: string;
}) {
  // A standalone native app must never depend on Metro's host or the phone's
  // localhost. Development and the existing browser service keep local pairing.
  if (platform !== 'web' && !development) {
    const value = configured || HOSTED_API_URL;
    const parsed = new URL(value);
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password || /^(localhost$|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(parsed.hostname) || parsed.hostname.endsWith('.local') || parsed.hostname === '[::1]') throw new Error('A release build requires the hosted HTTPS service.');
    return value.replace(/\/$/, '');
  }
  return configured || `http://${hostname}:${port}`;
}
