import { authNavigationPath, authReturnPath, readAuthIntent, rememberAuthIntent, safeReturnPath } from "./auth-intent";

export function embeddedBrowser(agent = navigator.userAgent): string | null {
  if (/Instagram/i.test(agent)) return "Instagram";
  if (/FBAN|FBAV|FB_IAB/i.test(agent)) return "Facebook";
  if (/TikTok|musical_ly|BytedanceWebview/i.test(agent)) return "TikTok";
  return null;
}

export function externalBrowserName(agent = navigator.userAgent) {
  return /iPhone|iPad|iPod/i.test(agent) ? "Safari" : /Android/i.test(agent) ? "Chrome" : "your browser";
}

export function externalBrowserLink(href: string, agent = navigator.userAgent) {
  const url = new URL(href);
  // Instagram ignores direct x-safari links on current iOS releases. Its
  // external-browser route must be opened by the listener's explicit tap.
  if (/iPhone|iPad|iPod/i.test(agent) && embeddedBrowser(agent) === "Instagram")
    return `instagram://extbrowser/?url=${encodeURIComponent(url.href)}`;
  if (/iPhone|iPad|iPod/i.test(agent)) return url.href.replace(/^https?:/, "x-safari-https:");
  if (/Android/i.test(agent)) return `intent://${url.host}${url.pathname}${url.search}#Intent;scheme=${url.protocol.slice(0, -1)};package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(url.href)};end`;
  return url.href;
}

// Transfer only a public destination and track identifier. OAuth codes, tokens
// and PKCE verifiers must be created and consumed in the destination browser.
export function browserHandoffUrl() {
  const pending = readAuthIntent();
  const url = new URL(location.pathname === "/signup" ? "/signup" : "/login", location.origin);
  url.searchParams.set("handoff", "google");
  url.searchParams.set("returnTo", authReturnPath(pending));
  if (pending?.key) url.searchParams.set("resumeTrack", pending.key);
  if (pending?.scrollTop) url.searchParams.set("resumeAt", String(Math.round(pending.scrollTop)));
  return url.href;
}

export function hasBrowserHandoff() {
  const params = new URLSearchParams(location.search);
  return /^\/(?:signup|login)\/?$/.test(location.pathname) && params.get("handoff") === "google" && !embeddedBrowser() && !!safeReturnPath(params.get("returnTo"));
}

export function consumeBrowserHandoff() {
  if (!hasBrowserHandoff()) return false;
  const params = new URLSearchParams(location.search);
  const destination = safeReturnPath(params.get("returnTo"));
  if (!destination) return false;
  const key = params.get("resumeTrack") || "";
  const validTrack = /^[a-zA-Z0-9._]{1,30}\/[a-zA-Z0-9_-]{1,100}$/.test(key);
  const scroll = Number(params.get("resumeAt"));
  const pending = rememberAuthIntent(destination, Number.isFinite(scroll) ? Math.min(10000000, Math.max(0, scroll)) : 0,
    validTrack ? { key, queue: [], context: `artist:${key.split("/")[0]}` } : undefined);
  history.replaceState({}, "", authNavigationPath(location.pathname, pending));
  return true;
}
