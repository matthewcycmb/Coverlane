import { analyticsAllowed, analyticsRoute, cleanAnalyticsUrl } from "./analytics-safety";
declare const __COVERLANE_ANALYTICS_ENABLED__: boolean;
type Properties = Record<string, string | number | boolean | undefined>;
export type AnalyticsCommand = { kind: "capture"; event: string; properties: Properties; timestamp: number }
  | { kind: "identity"; id: string | null } | { kind: "route"; url: string } | { kind: "error"; stage: string; properties: Properties };
declare global {
  interface Window { coverlaneAnalytics?: { connect: (send: (command: AnalyticsCommand) => void) => void }; }
}
let send: ((command: AnalyticsCommand) => void) | undefined;
const queue: AnalyticsCommand[] = [];
let scheduled = false, lastPage = "", signedIn = false;
function command(value: AnalyticsCommand) {
  try {
    if (typeof __COVERLANE_ANALYTICS_ENABLED__ === "undefined" || !__COVERLANE_ANALYTICS_ENABLED__ || !analyticsAllowed()) return;
    if (send) send(value);
    else { if (queue.length < 100) queue.push(value); schedule(); }
  } catch { /* Analytics must never interrupt playback or authentication. */ }
}
function schedule() {
  if (scheduled) return;
  scheduled = true;
  window.coverlaneAnalytics = { connect: callback => { send = callback; for (const value of queue.splice(0)) { try { callback(value); } catch {} } } };
  requestAnimationFrame(() => {
    const script = document.createElement("script");
    script.src = "/analytics.js"; script.async = true;
    script.onerror = () => { queue.length = 0; };
    document.head.append(script);
  });
}
export function track(event: string, properties: Properties = {}) {
  command({ kind: "capture", event, properties: { ...analyticsRoute(), signed_in: signedIn, ...properties }, timestamp: Date.now() });
}
export function analyticsIdentity(id: string | null) { signedIn = !!id; command({ kind: "identity", id }); }
export function analyticsNavigate(url: string) { command({ kind: "route", url }); }
export function analyticsPage(url: string) {
  const key = cleanAnalyticsUrl(url);
  if (lastPage === key) return;
  lastPage = key;
  analyticsNavigate(url);
  track("$pageview", analyticsRoute(url));
}
export function analyticsError(stage: string, properties: Properties = {}) { command({ kind: "error", stage, properties }); }
const authAttemptKey = "coverlane-auth-analytics";
export function analyticsAuthStarted(mode: string, method: string) {
  const attempt = { mode, method, startedAt: Date.now() };
  try { localStorage.setItem(authAttemptKey, JSON.stringify(attempt)); } catch {}
  track("authentication_started", { mode, method });
}
export function analyticsAuthCompleted() {
  try {
    const raw = localStorage.getItem(authAttemptKey);
    localStorage.removeItem(authAttemptKey);
    if (!raw) return;
    const value = JSON.parse(raw);
    if (value.startedAt > Date.now() - 86400000) track("authentication_completed", { mode: value.mode, method: value.method });
  } catch {}
}
