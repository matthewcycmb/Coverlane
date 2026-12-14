// Persistent listener measurement retains explicit consent. Website traffic
// uses cookieless measurement without a persistent browser or account ID.
export const privacyChoiceKey = 'coverlane-privacy-choice';
export const privacyChoiceVersion = 1;
export const privacyChangeEvent = 'coverlane-privacy-change';
export type PrivacyChoice = { version: number; analytics: boolean; recordings: boolean; savedAt: number };
declare global { interface Window { coverlaneOptionalTrackingBlocked?: boolean; } }
const choiceLifetime = 180 * 24 * 60 * 60 * 1000;

export function privacySignal() {
  return navigator.doNotTrack === '1' || (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true;
}
export function readPrivacyChoice(): PrivacyChoice | null {
  try {
    const value = JSON.parse(localStorage.getItem(privacyChoiceKey) || 'null');
    if (value?.version !== privacyChoiceVersion || typeof value.analytics !== 'boolean' || typeof value.recordings !== 'boolean'
      || !Number.isFinite(value.savedAt) || value.savedAt > Date.now() || Date.now() - value.savedAt > choiceLifetime) return null;
    return value;
  } catch { return null; }
}
export function optionalAnalyticsAllowed() {
  try { return !window.coverlaneOptionalTrackingBlocked && !privacySignal() && localStorage.getItem('coverlane-analytics-opt-out') !== '1' && readPrivacyChoice()?.analytics === true; }
  catch { return false; }
}
export function anonymousAnalyticsAllowed() {
  if (window.coverlaneOptionalTrackingBlocked || privacySignal()) return false;
  try { return localStorage.getItem('coverlane-analytics-opt-out') !== '1' && readPrivacyChoice()?.analytics !== false; }
  catch { return true; } // Cookieless measurement does not need browser storage.
}
export function saveAnonymousAnalyticsChoice(allowed: boolean) {
  const enabled = allowed && !privacySignal();
  window.coverlaneOptionalTrackingBlocked = !enabled;
  let remembered = true;
  try {
    localStorage.setItem('coverlane-analytics-opt-out', enabled ? '0' : '1');
    // Enabling anonymous counts must not grant consent to persistent tracking.
    if (enabled && readPrivacyChoice()?.analytics === false) localStorage.removeItem(privacyChoiceKey);
  } catch { remembered = false; }
  window.dispatchEvent(new Event(privacyChangeEvent));
  if (!enabled) clearOptionalStorage();
  return remembered;
}
export function clearLegacyPostHogStorage() {
  for (const storage of [() => localStorage, () => sessionStorage]) {
    try {
      const target = storage();
      for (const key of Object.keys(target)) {
        if (/^(ph_|__ph_opt_in_out_)/.test(key) || key === 'coverlane-auth-analytics') target.removeItem(key);
      }
    } catch { /* Storage is not required for anonymous pageviews. */ }
  }
  try {
    for (const cookie of document.cookie.split(';')) {
      const name = cookie.trim().split('=')[0];
      if (!/^(ph_|__ph_opt_in_out_)/.test(name)) continue;
      for (const domain of ['', location.hostname, '.coverlane.app']) {
        document.cookie = `${name}=; Max-Age=0; Path=/; SameSite=Lax${domain ? `; Domain=${domain}` : ''}`;
      }
    }
  } catch { /* Cookies may be disabled. */ }
}
export function optionalRecordingsAllowed() {
  return optionalAnalyticsAllowed() && readPrivacyChoice()?.recordings === true;
}
export function clearOptionalStorage() {
  // Remove only Coverlane's analytics data; never touch authentication/library.
  for (const storage of [() => localStorage, () => sessionStorage]) {
    try {
      const target = storage();
      for (const key of Object.keys(target)) {
        if (/^ph_/.test(key) || ['coverlane-auth-analytics', 'coverlane-listener-id'].includes(key)) target.removeItem(key);
      }
    } catch { /* Storage may be disabled. Tracking remains off. */ }
  }
}
export function savePrivacyChoice(analytics: boolean, recordings: boolean) {
  const allowed = analytics && !privacySignal();
  try {
    localStorage.setItem(privacyChoiceKey, JSON.stringify({ version: privacyChoiceVersion, analytics: allowed, recordings: allowed && recordings, savedAt: Date.now() }));
    localStorage.setItem('coverlane-analytics-opt-out', allowed ? '0' : '1');
  } catch {
    // A partially written choice must not accidentally enable tracking.
    window.coverlaneOptionalTrackingBlocked = true;
    try { localStorage.removeItem(privacyChoiceKey); } catch {}
    window.dispatchEvent(new Event(privacyChangeEvent));
    return false;
  }
  window.coverlaneOptionalTrackingBlocked = false;
  // Consumers stop active recording before clearing its persistence.
  window.dispatchEvent(new Event(privacyChangeEvent));
  if (!allowed) clearOptionalStorage();
  return true;
}
