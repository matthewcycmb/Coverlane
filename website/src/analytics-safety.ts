export const analyticsOptOutKey = "coverlane-analytics-opt-out";
export function analyticsAllowed() {
  if (location.hostname !== "coverlane.app") return false;
  if (navigator.doNotTrack === "1" || (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl) return false;
  try { return localStorage.getItem(analyticsOptOutKey) !== "1"; } catch { return false; }
}
export function cleanAnalyticsUrl(value: string, referrer = false) {
  if (referrer && (!value || value === "$direct")) return "$direct";
  try {
    const url = new URL(value, location.origin);
    if (referrer) return url.origin + "/";
    const parts = url.pathname.split("/").filter(Boolean);
    if (parts[0] === "shared") url.pathname = "/shared/";
    if (parts[0] === "playlist" && parts[1] !== "artist") url.pathname = "/playlist/private/";
    url.search = url.searchParams.get("view") === "songs" ? "?view=songs" : "";
    url.hash = "";
    url.username = ""; url.password = "";
    return url.href;
  } catch { return ""; }
}
export function analyticsRoute(value = location.href) {
  const url = new URL(cleanAnalyticsUrl(value), location.origin);
  const parts = url.pathname.split("/").filter(Boolean);
  return { $current_url: url.href, $pathname: url.pathname, page_type: parts[0] || "home", creator: parts[0] === "artist" ? parts[1] : parts[0] === "playlist" && parts[1] === "artist" ? parts[2] : undefined };
}
export function recordingAllowed(value = location.href) {
  const url = new URL(value, location.origin), first = url.pathname.split("/")[1];
  return ["", "artist", "mix", "playlist", "leaderboard", "privacy", "terms", "support", "copyright"].includes(first)
    && !(first === "playlist" && !url.pathname.startsWith("/playlist/artist/"))
    && !["code", "access_token", "refresh_token", "token", "authFlow", "returnTo"].some(key => url.searchParams.has(key));
}

// Apply to SDK-generated metadata too: URLs can otherwise contain OAuth codes,
// private playlist IDs, search text and email-confirmation parameters.
export function sanitizeAnalyticsProperties(properties: Record<string, unknown>): Record<string, unknown> {
  const clean: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(properties)) {
    if (key === "title" || key === "$title") continue;
    if (/email|password|authorization|access_token|refresh_token|search_query/i.test(key)) continue;
    if (key === "$snapshot_data" && Array.isArray(value)) {
      // rrweb metadata carries the page URL independently of event properties.
      clean[key] = value.map(snapshot => snapshot?.type === 4 && snapshot.data?.href
        ? { ...snapshot, data: { ...snapshot.data, href: cleanAnalyticsUrl(snapshot.data.href) } }
        : snapshot);
    } else if (key === "$set" || key === "$set_once") {
      if (value && typeof value === "object") clean[key] = sanitizeAnalyticsProperties(value as Record<string, unknown>);
    } else if (typeof value === "string" && /url|referrer/i.test(key)) clean[key] = cleanAnalyticsUrl(value, /referrer/i.test(key));
    else if (typeof value === "string" && /pathname/i.test(key)) clean[key] = new URL(cleanAnalyticsUrl(value), location.origin).pathname;
    else if (/^(\$initial_)?(utm_|gclid|fbclid|msclkid|ttclid|gbraid|wbraid)/.test(key)) {
      if (/utm_(source|medium|campaign|content)$/.test(key) && typeof value === "string" && /^[a-z0-9_.:-]{1,100}$/i.test(value)) clean[key] = value;
    } else clean[key] = value;
  }
  return clean;
}
