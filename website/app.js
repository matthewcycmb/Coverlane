// @ts-check

/** @typedef {{ id: string, title: string, artwork: string, likeCount: number | null, duration: number, sourceUrl: string }} Track */
/** @typedef {{ username: string, displayName: string, avatar: string, instagramUrl: string, tracks: Track[] }} Profile */

/** @param {string} selector @returns {HTMLElement} */
function element(selector) {
  const node = document.querySelector(selector);
  if (!(node instanceof HTMLElement)) throw new Error(`Missing element: ${selector}`);
  return node;
}

/** @type {Profile} */
const profile = JSON.parse(element('#profile-data').textContent || '{}');
/** @type {{ appStoreUrl: string, profilePath: string, playlistName?: string }} */
const config = JSON.parse(element('#site-config').textContent || '{}');
const dialog = /** @type {HTMLDialogElement} */ (element('#action-dialog'));
const searchInput = /** @type {HTMLInputElement} */ (element('#search-input'));
const followButton = element('#follow');
const shuffleButton = element('#shuffle');
const trackList = element('#track-list');
const tabs = Array.from(document.querySelectorAll('[role="tab"]'));
const storageKey = `songify.website.${profile.username}.v1`;
/** @type {{ following: boolean, saved: string[] }} */
let preferences = { following: false, saved: [] };
let storageAvailable = true;
try {
  const saved = JSON.parse(localStorage.getItem(storageKey) || '{}');
  preferences = { following: saved.following === true, saved: Array.isArray(saved.saved) ? saved.saved.filter((/** @type {unknown} */ id) => typeof id === 'string' && profile.tracks.some(track => track.id === id)) : [] };
} catch { storageAvailable = false; }

let expanded = false;
let shuffled = false;
let orderedTracks = [...profile.tracks];
let toastTimeout = 0;
/** @type {HTMLElement | null} */
let dialogTrigger = null;

/** @param {unknown} text */
function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character] || character);
}

/** @param {string} name */
function icon(name) {
  return `<svg class="icon" aria-hidden="true"><use href="#i-${name}"/></svg>`;
}

function savePreferences() {
  try { localStorage.setItem(storageKey, JSON.stringify(preferences)); return true; }
  catch { storageAvailable = false; return false; }
}

/** @param {string} message */
function notify(message) {
  const toast = element('#toast');
  window.clearTimeout(toastTimeout);
  toast.textContent = message;
  toast.classList.add('is-visible');
  toastTimeout = window.setTimeout(() => toast.classList.remove('is-visible'), 3400);
}

function updateFollow() {
  followButton.textContent = preferences.following ? 'Following' : 'Follow';
  followButton.setAttribute('aria-pressed', String(preferences.following));
}
updateFollow();
followButton.addEventListener('click', () => {
  preferences.following = !preferences.following;
  savePreferences();
  updateFollow();
  notify(preferences.following ? `Following ${profile.displayName} ${storageAvailable ? 'in this browser' : 'for this visit'}.` : `Unfollowed ${profile.displayName} in this browser.`);
});

/** @param {string} name @param {boolean} [focus] */
function selectTab(name, focus = false) {
  tabs.forEach(tab => {
    const active = tab.id === `tab-${name}`;
    tab.setAttribute('aria-selected', String(active));
    tab.setAttribute('tabindex', active ? '0' : '-1');
    element(`#${tab.getAttribute('aria-controls')}`).hidden = !active;
    if (active && focus && tab instanceof HTMLElement) tab.focus();
  });
}
tabs.forEach((tab, index) => {
  tab.addEventListener('click', () => selectTab(tab.id.replace('tab-', '')));
  tab.addEventListener('keydown', event => {
    if (!(event instanceof KeyboardEvent)) return;
    let next;
    if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
    if (event.key === 'ArrowLeft') next = (index - 1 + tabs.length) % tabs.length;
    if (event.key === 'Home') next = 0;
    if (event.key === 'End') next = tabs.length - 1;
    if (next === undefined) return;
    event.preventDefault();
    selectTab(tabs[next].id.replace('tab-', ''), true);
  });
});

/** @param {number} duration */
function formatDuration(duration) { const seconds = Math.floor(duration); return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`; }

/** @param {Track} track @param {number} index */
function trackMarkup(track, index) {
  const likes = track.likeCount == null ? 'Song' : `${track.likeCount.toLocaleString('en-US')} likes`;
  return `<li class="track-row" data-track-id="${escapeHtml(track.id)}"><span class="track-number" aria-hidden="true">${index + 1}</span><a class="track-link" href="${escapeHtml(config.appStoreUrl)}" data-track="${escapeHtml(track.id)}" aria-label="Listen to ${escapeHtml(track.title)} on Coverlane"><img class="track-art" src="${escapeHtml(track.artwork)}" alt="" width="52" height="52" loading="lazy"><span class="track-copy"><span class="track-title">${escapeHtml(track.title)}</span><span class="track-likes">${likes}</span></span></a><span class="track-duration">${formatDuration(track.duration)}</span><button class="track-options" data-options="${escapeHtml(track.id)}" aria-label="Options for ${escapeHtml(track.title)}" aria-haspopup="dialog">${icon('more')}</button></li>`;
}

function renderTracks() {
  const query = searchInput.value.trim().toLocaleLowerCase();
  const matches = orderedTracks.filter(track => `${track.title} ${profile.displayName}`.toLocaleLowerCase().includes(query));
  const visible = query || expanded ? matches : matches.slice(0, 10);
  trackList.innerHTML = visible.map(trackMarkup).join('');
  element('#empty-state').hidden = visible.length > 0;
  element('#see-all').hidden = !!query || profile.tracks.length <= 10;
  element('#see-all').textContent = expanded ? 'Show fewer tracks' : `See all ${profile.tracks.length} tracks`;
  element('#music-title').textContent = query ? 'Search results' : shuffled ? 'Shuffled tracks' : config.playlistName || (expanded ? 'All tracks' : 'Popular');
  element('#catalog-caption').textContent = query ? `${matches.length} ${matches.length === 1 ? 'track' : 'tracks'}` : shuffled ? 'A new order. Same artist.' : 'A good place to start';
  element('#search-status').textContent = query ? `${matches.length} ${matches.length === 1 ? 'track' : 'tracks'} found.` : '';
}

element('#see-all').addEventListener('click', () => {
  expanded = !expanded;
  renderTracks();
  if (!expanded) element('#tab-music').scrollIntoView({ block: 'start', behavior: 'instant' });
});
shuffleButton.addEventListener('click', () => {
  if (!profile.tracks.length) return;
  shuffled = !shuffled;
  orderedTracks = [...profile.tracks];
  if (shuffled) {
    for (let i = orderedTracks.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [orderedTracks[i], orderedTracks[j]] = [orderedTracks[j], orderedTracks[i]];
    }
    if (orderedTracks.length > 1 && orderedTracks[0].id === profile.tracks[0].id) [orderedTracks[0], orderedTracks[1]] = [orderedTracks[1], orderedTracks[0]];
  }
  shuffleButton.setAttribute('aria-pressed', String(shuffled));
  selectTab('music');
  renderTracks();
  notify(shuffled ? 'Tracks shuffled. Find a new favorite.' : 'Back to most popular.');
});

element('#open-search').addEventListener('click', () => {
  selectTab('music');
  element('#track-search').hidden = false;
  element('#open-search').setAttribute('aria-expanded', 'true');
  searchInput.focus({ preventScroll: true });
  element('#track-search').scrollIntoView({ block: 'center', behavior: 'instant' });
});
searchInput.addEventListener('input', renderTracks);
element('#clear-search').addEventListener('click', () => { searchInput.value = ''; renderTracks(); searchInput.focus(); });
element('#close-search').addEventListener('click', () => {
  searchInput.value = '';
  element('#track-search').hidden = true;
  element('#open-search').setAttribute('aria-expanded', 'false');
  renderTracks();
  element('#open-search').focus();
});
searchInput.addEventListener('keydown', event => { if (event.key === 'Escape') element('#close-search').click(); });

/** @param {string} markup */
function openDialog(markup) {
  if (!dialog.open) dialogTrigger = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  element('#dialog-content').innerHTML = markup;
  if (!dialog.open) dialog.showModal();
  document.body.style.overflow = 'hidden';
  element('#close-dialog').focus({ preventScroll: true });
}

element('#close-dialog').addEventListener('click', () => dialog.close());
dialog.addEventListener('close', () => { document.body.style.overflow = ''; dialogTrigger?.focus({ preventScroll: true }); });
dialog.addEventListener('click', event => {
  if (event.target !== dialog) return;
  const bounds = dialog.getBoundingClientRect();
  if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
});

/** @param {Track} track */
function showTrack(track) {
  openDialog(`<img class="dialog-art" src="${escapeHtml(track.artwork)}" alt="" width="100" height="100"><h2 class="dialog-heading" id="dialog-title">Keep listening on Coverlane.</h2><p class="dialog-track-title">${escapeHtml(track.title)}</p><p class="dialog-copy">Find this track and ${escapeHtml(profile.displayName)}’s full ${profile.tracks.length}-track playlist in the app.</p><a class="primary-button dialog-primary" href="${escapeHtml(config.appStoreUrl)}">${icon('play')}Open in Coverlane</a><a class="dialog-action" href="${escapeHtml(track.sourceUrl)}" target="_blank" rel="noopener noreferrer">${icon('instagram')}Watch the original Reel</a>`);
}

/** @param {Track} [track] */
function copyrightUrl(track) {
  const query = new URLSearchParams({ artist: profile.username });
  if (track) query.set('track', track.id);
  return `/copyright/?${query.toString()}#report`;
}

/** @param {Track} track */
function showTrackOptions(track) {
  const saved = preferences.saved.includes(track.id);
  openDialog(`<img class="dialog-art" src="${escapeHtml(track.artwork)}" alt="" width="100" height="100"><h2 class="dialog-heading" id="dialog-title">${escapeHtml(track.title)}</h2><p class="dialog-artist">${escapeHtml(profile.displayName)}</p><a class="dialog-action" href="${escapeHtml(config.appStoreUrl)}">${icon('play')}Listen on Coverlane</a><button class="dialog-action" data-save="${escapeHtml(track.id)}" data-saved="${saved}" aria-pressed="${saved}">${icon('heart')}${saved ? 'Saved in this browser' : 'Save in this browser'}</button><a class="dialog-action" href="${escapeHtml(track.sourceUrl)}" target="_blank" rel="noopener noreferrer">${icon('instagram')}Watch the original Reel</a><a class="dialog-action" href="${escapeHtml(copyrightUrl(track))}">${icon('flag')}Report copyright issue</a><button class="dialog-action" data-share="${escapeHtml(track.id)}">${icon('share')}Share track</button><p class="dialog-note">Saved tracks stay in this browser.</p>`);
}

trackList.addEventListener('click', event => {
  if (!(event.target instanceof Element)) return;
  const action = event.target.closest('[data-track], [data-options]');
  if (!action) return;
  // Preserve normal link behavior for opening in a new tab.
  if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  const track = profile.tracks.find(item => item.id === (action.getAttribute('data-track') || action.getAttribute('data-options')));
  if (!track) return;
  event.preventDefault();
  if (action.hasAttribute('data-options')) showTrackOptions(track); else showTrack(track);
});

element('#profile-options').addEventListener('click', () => {
  openDialog(`<h2 class="dialog-heading" id="dialog-title">${escapeHtml(profile.displayName)}</h2><p class="dialog-artist">@${escapeHtml(profile.username)}</p><a class="dialog-action" href="${escapeHtml(config.appStoreUrl)}">${icon('play')}Open playlist in Coverlane</a><button class="dialog-action" data-share="profile">${icon('share')}Share profile</button><a class="dialog-action" href="${escapeHtml(profile.instagramUrl)}" target="_blank" rel="noopener noreferrer">${icon('instagram')}View on Instagram</a><button class="dialog-action" data-show-saved>${icon('heart')}Saved tracks (${preferences.saved.length})</button><a class="dialog-action" href="${escapeHtml(copyrightUrl())}">${icon('flag')}Report a rights concern</a>`);
});

/** @param {Track} [track] */
async function share(track) {
  const url = new URL(config.profilePath, window.location.origin);
  if (track) url.searchParams.set('track', track.id);
  const title = track ? `${track.title} · ${profile.displayName} on Coverlane` : `${profile.displayName} on Coverlane`;
  if (navigator.share) {
    try { await navigator.share({ title, url: url.href }); return; }
    catch (error) { if (error instanceof Error && error.name === 'AbortError') return; }
  }
  try { await navigator.clipboard.writeText(url.href); notify(track ? 'Track link copied.' : 'Profile link copied.'); }
  catch {
    openDialog(`<h2 class="dialog-heading" id="dialog-title">Share ${track ? 'track' : 'profile'}</h2><p class="dialog-copy">Copy this link to share ${escapeHtml(profile.displayName)}’s music.</p><label class="sr-only" for="share-url">Share link</label><input class="share-input" id="share-url" value="${escapeHtml(url.href)}" readonly>`);
    const input = /** @type {HTMLInputElement} */ (element('#share-url'));
    input.focus(); input.select();
  }
}

dialog.addEventListener('click', event => {
  if (!(event.target instanceof Element)) return;
  const save = event.target.closest('[data-save]');
  const sharing = event.target.closest('[data-share]');
  if (save) {
    const track = profile.tracks.find(item => item.id === save.getAttribute('data-save'));
    if (!track) return;
    const wasSaved = preferences.saved.includes(track.id);
    preferences.saved = wasSaved ? preferences.saved.filter(id => id !== track.id) : [...preferences.saved, track.id];
    savePreferences();
    save.setAttribute('data-saved', String(!wasSaved));
    save.setAttribute('aria-pressed', String(!wasSaved));
    save.innerHTML = `${icon('heart')}${wasSaved ? 'Save in this browser' : 'Saved in this browser'}`;
    notify(wasSaved ? 'Removed from saved tracks.' : `Track saved ${storageAvailable ? 'in this browser' : 'for this visit'}.`);
  }
  if (sharing) void share(profile.tracks.find(item => item.id === sharing.getAttribute('data-share')));
  if (event.target.closest('[data-show-saved]')) {
    const saved = profile.tracks.filter(track => preferences.saved.includes(track.id));
    openDialog(`<h2 class="dialog-heading" id="dialog-title">Saved tracks</h2><p class="dialog-copy">${saved.length ? 'Your favorites, saved in this browser.' : 'Save a track from its options menu to find it here.'}</p>${saved.map(track => `<a class="dialog-action" href="${escapeHtml(config.appStoreUrl)}">${icon('play')}<span>${escapeHtml(track.title)}</span></a>`).join('')}`);
  }
});
element('#footer-share').addEventListener('click', () => void share());

const sharedTrackId = new URLSearchParams(window.location.search).get('track');
const sharedTrack = profile.tracks.find(track => track.id === sharedTrackId);
if (sharedTrack) showTrack(sharedTrack);
