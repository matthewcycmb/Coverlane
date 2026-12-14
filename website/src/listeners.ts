import { useEffect, useState, useSyncExternalStore } from "react";
import { webRequest } from "./client";
import type { Track } from "./types";
import { optionalAnalyticsAllowed, privacyChangeEvent } from './privacy-consent';

const visitorKey = "coverlane-listener-id";
let visitor: string | undefined;
export function listenerVisitorId() {
  if (visitor) return visitor;
  try {
    const saved = optionalAnalyticsAllowed() ? localStorage.getItem(visitorKey) : null;
    if (saved && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(saved)) return visitor = saved;
  } catch { /* Private browsing can disable persistent storage. */ }
  visitor = crypto.randomUUID();
  try { if (optionalAnalyticsAllowed()) localStorage.setItem(visitorKey, visitor); } catch { /* Keep this session's identity. */ }
  return visitor;
}
window.addEventListener(privacyChangeEvent, () => { visitor = undefined; });
type Count = { monthlyListeners: number; observedAt: string };
let counts: Record<string, Count> = {};
const playVersions = new Map<string, number>();
const subscriptions = new Set<() => void>();
const subscribe = (fn: () => void) => { subscriptions.add(fn); return () => { subscriptions.delete(fn); }; };
const snapshot = () => counts;
function receive(username: string, result: Count) {
  if (!Number.isSafeInteger(result?.monthlyListeners) || result.monthlyListeners < 0 || !Number.isFinite(Date.parse(result.observedAt))) return false;
  // An older poll must not overwrite a newly acknowledged play.
  if (counts[username] && Date.parse(counts[username].observedAt) > Date.parse(result.observedAt)) return true;
  counts = { ...counts, [username]: result };
  subscriptions.forEach(fn => fn());
  return true;
}
export async function recordListener(song: Track, receipt?: string) {
  if (!receipt || !optionalAnalyticsAllowed()) return; // Playback remains available without optional measurement.
  playVersions.set(song.username, (playVersions.get(song.username) || 0) + 1);
  const body = { username: song.username, id: song.id, visitorId: listenerVisitorId(), receipt };
  for (let attempt = 0; attempt < 2; attempt++) {
    if (!optionalAnalyticsAllowed()) return;
    try { receive(song.username, await webRequest("listen", body)); return; }
    catch { if (!attempt) await new Promise(resolve => setTimeout(resolve, 1500)); }
  }
}
type RefreshState = { state: "loading" | "current" | "stale"; updatedAt: string | null };
function pollListeners(usernames: string[], onRefresh?: (state: RefreshState) => void) {
  let pending = false, disposed = false, updatedAt: string | null = null;
  const refresh = async () => {
    if (pending || disposed || document.visibilityState !== "visible") return;
    pending = true;
    const results = await Promise.all(usernames.map(async username => {
      const version = playVersions.get(username);
      try {
        const result = await webRequest("listeners", { username });
        if (disposed) return false;
        return version !== playVersions.get(username) || receive(username, result);
      } catch { return false; /* Retain the last known count offline. */ }
    }));
    pending = false;
    if (disposed) return;
    const current = results.every(Boolean);
    if (current) updatedAt = new Date().toISOString();
    onRefresh?.({ state: current ? "current" : "stale", updatedAt });
  };
  void refresh();
  const timer = setInterval(refresh, 30000);
  window.addEventListener("focus", refresh);
  document.addEventListener("visibilitychange", refresh);
  return () => { disposed = true; clearInterval(timer); window.removeEventListener("focus", refresh); document.removeEventListener("visibilitychange", refresh); };
}
export function useMonthlyListeners(route: string) {
  const values = useSyncExternalStore(subscribe, snapshot);
  const username = route.match(/^\/artist\/([a-zA-Z0-9._]+)(?:\/|$|\?)/)?.[1];
  useEffect(() => {
    if (username) return pollListeners([username]);
  }, [username]);
  return values;
}

export function useLeaderboardListeners(usernames: string[]) {
  // Ranking changes must not restart the timer or trigger extra network requests.
  const key = [...usernames].sort().join(",");
  const [status, setStatus] = useState<RefreshState>({ state: "loading", updatedAt: null });
  useEffect(() => {
    if (key) return pollListeners(key.split(","), setStatus);
  }, [key]);
  return status;
}
