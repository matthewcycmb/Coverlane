import { eligibleMusic } from '../../supabase/functions/_shared/music-profile';
import { API_URL } from './api';
import { localStorage } from './storage';
import type { Library } from './types';

const key = `songify.library.v1:${API_URL}`;
const maximumAge = 24 * 60 * 60 * 1000;
export function readLibrarySnapshot(): Library | undefined {
  try {
    const raw = localStorage.get(key);
    if (!raw) return;
    const saved = JSON.parse(raw);
    if (typeof saved.savedAt !== 'number' || Date.now() - saved.savedAt > maximumAge || !Array.isArray(saved.library?.playlists)) return;
    if (!saved.library.playlists.every((p: { username?: unknown; tracks?: unknown }) => typeof p.username === 'string' && Array.isArray(p.tracks))) return;
    return { ...saved.library, playlists: (saved.library as Library).playlists.map(p => ({ ...p, tracks: p.tracks.filter(eligibleMusic) })), jobs: [], artwork: saved.library.artwork?.expiresAt > Date.now() + 5000 ? saved.library.artwork : undefined };
  } catch { /* A corrupt/full cache must not prevent a network launch. */ }
}
export function saveLibrarySnapshot(library: Library) {
  try { localStorage.set(key, JSON.stringify({ savedAt: Date.now(), library: { ...library, jobs: [] } })); }
  catch { /* Storage is a speed optimization, not a prerequisite for listening. */ }
}
