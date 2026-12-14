import { analyticsAllowed, analyticsPageKey, analyticsRoute } from "./analytics-safety";
import { privacyChangeEvent } from './privacy-consent';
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
let authAttempt: { mode: string; method: string } | undefined;
let authCompleted = false;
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
  // Load asynchronously right away. requestAnimationFrame can stall in a
  // background tab, losing a landing that closes before its first paint.
  const script = document.createElement("script");
  script.src = "/analytics.js"; script.async = true;
  script.onerror = () => { queue.length = 0; scheduled = false; script.remove(); };
  script.onload = () => { if (!send) { scheduled = false; script.remove(); } };
  document.head.append(script);
}
export function track(event: string, properties: Properties = {}) {
  command({ kind: "capture", event, properties: { ...analyticsRoute(), signed_in: signedIn, ...properties }, timestamp: Date.now() });
}
export function analyticsIdentity(id: string | null) { signedIn = !!id; }
export function analyticsNavigate(url: string) { command({ kind: "route", url }); }
export function analyticsPage(url: string) {
  if (!analyticsAllowed()) return;
  const key = analyticsPageKey(url);
  if (lastPage === key) return;
  lastPage = key;
  analyticsNavigate(url);
  track("$pageview", analyticsRoute(url));
}
export function analyticsError(stage: string, properties: Properties = {}) { command({ kind: "error", stage, properties }); }
export function analyticsAuthStarted(mode: string, method: string) {
  if (!analyticsAllowed()) return;
  authAttempt = { mode, method };
  authCompleted = false;
  track("authentication_started", { mode, method });
}
export function analyticsAuthCompleted() {
  if (authCompleted || !analyticsAllowed()) return;
  authCompleted = true;
  track("authentication_completed", authAttempt || { mode: 'unknown', method: 'redirect' });
  authAttempt = undefined;
}
window.addEventListener(privacyChangeEvent, () => {
  queue.length = 0;
  // Let an already loaded SDK apply withdrawal/opt-in before sending anything.
  queueMicrotask(() => {
    if (!analyticsAllowed()) return;
    analyticsPage(location.href);
  });
});
window.addEventListener('pageshow', event => {
  if (!event.persisted) return;
  lastPage = '';
  analyticsPage(location.href);
});
