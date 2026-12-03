export type PendingPlayback = {
  key: string;
  queue: string[];
  context?: string | null;
};
export type AuthIntent = Partial<PendingPlayback> & {
  id: string;
  returnTo: string;
  scrollTop: number;
  savedAt: number;
};

const sessionKey = "coverlane-intent";
const sharedPrefix = "coverlane-auth-intent:";
const lifetime = 24 * 60 * 60 * 1000;
let memory: AuthIntent | null = null;
let sharedMemory = false;

export function isAuthPath(path: string) {
  return /^\/(?:login|signup|reset|recover|auth)(?:\/|\?|$)/.test(path);
}

// Only app routes may be used as a post-auth destination. Never accept an
// external URL, a protocol-relative URL, or another auth/callback route.
export function safeReturnPath(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 4096 || !value.startsWith("/") || value.startsWith("//") || /[\\\u0000-\u0020]/.test(value)) return null;
  try {
    const url = new URL(value, location.origin);
    if (url.origin !== location.origin || !/^\/(?:$|(?:artist|playlist|shared|mix|search|library|profile|settings|leaderboard)(?:\/|$))/.test(url.pathname)) return null;
    return url.pathname + url.search + url.hash;
  } catch { return null; }
}

function decode(raw: string | null): AuthIntent | null {
  try {
    const value = JSON.parse(raw || "null");
    if (!value || typeof value.id !== "string" || !/^[\w-]{1,80}$/.test(value.id) || !Number.isFinite(value.savedAt) || value.savedAt < Date.now() - lifetime) return null;
    const returnTo = safeReturnPath(value.returnTo);
    if (!returnTo) return null;
    return {
      id: value.id, returnTo, savedAt: value.savedAt,
      scrollTop: Number.isFinite(value.scrollTop) ? Math.max(0, value.scrollTop) : 0,
      key: typeof value.key === "string" ? value.key : undefined,
      queue: Array.isArray(value.queue) ? value.queue.filter((key: unknown) => typeof key === "string").slice(0, 10000) : [],
      context: typeof value.context === "string" ? value.context : null,
    };
  } catch { return null; }
}

export function readAuthIntent(): AuthIntent | null {
  const params = new URLSearchParams(location.search);
  const id = params.get("intent");
  let pending = memory;
  try {
    pending = id
      ? decode(localStorage.getItem(sharedPrefix + id)) || (!sharedMemory && memory?.id === id ? memory : null)
      : decode(sessionStorage.getItem(sessionKey)) || memory;
  } catch {}
  if (!pending || (id && pending.id !== id) || pending.savedAt < Date.now() - lifetime) return null;
  if (params.has("returnTo") && safeReturnPath(params.get("returnTo")) !== pending.returnTo) return null;
  return pending;
}

export function clearAuthIntent(pending: AuthIntent | null) {
  const id = pending?.id || new URLSearchParams(location.search).get("intent");
  if (!id || !/^[\w-]{1,80}$/.test(id)) return;
  if (memory?.id === id) memory = null;
  try {
    if (decode(sessionStorage.getItem(sessionKey))?.id === id) sessionStorage.removeItem(sessionKey);
  } catch {}
  try { localStorage.removeItem(sharedPrefix + id); } catch {}
}

export function rememberAuthIntent(returnTo: string, scrollTop: number, playback?: PendingPlayback) {
  clearAuthIntent(readAuthIntent());
  const pending: AuthIntent = {
    ...playback, id: crypto.randomUUID(), returnTo: safeReturnPath(returnTo) || "/",
    scrollTop, savedAt: Date.now(),
  };
  memory = pending;
  sharedMemory = false;
  try { sessionStorage.setItem(sessionKey, JSON.stringify(pending)); } catch {}
  try {
    // Email confirmation can open a new tab. A flow-specific key preserves the
    // selected song there without taking another tab's pending selection.
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith(sharedPrefix) && !decode(localStorage.getItem(key))) localStorage.removeItem(key);
    }
    localStorage.setItem(sharedPrefix + pending.id, JSON.stringify(pending));
    sharedMemory = true;
  } catch {}
  return pending;
}

export function authReturnPath(pending = readAuthIntent()) {
  const params = new URLSearchParams(location.search);
  return safeReturnPath(params.get("returnTo")) || pending?.returnTo || "/";
}

export function authNavigationPath(path: string, pending = readAuthIntent()) {
  const url = new URL(path, location.origin);
  const returnTo = pending?.returnTo || safeReturnPath(new URLSearchParams(location.search).get("returnTo"));
  if (returnTo) url.searchParams.set("returnTo", returnTo);
  if (pending) url.searchParams.set("intent", pending.id);
  return url.pathname + url.search;
}

export function authCallbackUrl(recovery = false) {
  return location.origin + authNavigationPath("/auth/callback" + (recovery ? "?next=recover" : ""));
}
