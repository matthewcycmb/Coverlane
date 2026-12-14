import { anonymousAnalyticsAllowed, clearLegacyPostHogStorage, clearOptionalStorage, privacyChangeEvent, privacyChoiceKey, privacySignal, saveAnonymousAnalyticsChoice } from './privacy-consent';
import './privacy-controls.css';

let initialized = false;
export function openPrivacyChoices() { location.assign('/privacy/#analytics'); }

export function initializePrivacyControls() {
  if (initialized) return;
  initialized = true;
  clearLegacyPostHogStorage();
  document.addEventListener('click', event => {
    if (event.target instanceof Element && event.target.closest('#analytics-choice, [data-privacy-choices]')) openPrivacyChoices();
  });
  // A permanent control on the privacy page, never an overlay on the player.
  const control = document.getElementById('analytics-privacy-control');
  if (control) {
    control.innerHTML = '<form class="privacy-preferences"><label><input type="checkbox" id="anonymous-analytics"> Count cookieless visits</label><button type="submit">Save privacy preferences</button><p role="status"></p></form>';
    const input = control.querySelector<HTMLInputElement>('input')!;
    const status = control.querySelector<HTMLElement>('[role=status]')!;
    const sync = () => {
      input.checked = anonymousAnalyticsAllowed();
      input.disabled = privacySignal();
      if (input.disabled) status.textContent = 'Your browser privacy signal keeps measurement off.';
    };
    sync();
    window.addEventListener(privacyChangeEvent, sync);
    control.querySelector('form')!.addEventListener('submit', event => {
      event.preventDefault();
      const remembered = saveAnonymousAnalyticsChoice(input.checked);
      status.textContent = remembered ? 'Your privacy preference has been saved.' : 'Applied to this tab. Browser storage is unavailable, so this preference cannot be remembered.';
    });
  }
  window.addEventListener('storage', event => {
    if (event.key === null || [privacyChoiceKey, 'coverlane-analytics-opt-out'].includes(event.key)) {
      window.dispatchEvent(new Event(privacyChangeEvent));
      if (!anonymousAnalyticsAllowed()) clearOptionalStorage();
    }
  });
  if (!anonymousAnalyticsAllowed()) clearOptionalStorage();
}

initializePrivacyControls();
