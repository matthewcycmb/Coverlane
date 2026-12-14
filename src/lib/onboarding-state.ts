import { coverStyleId } from './cover-styles.ts';

type Progress = { step?: string; completed_at?: string | null; artists?: string[]; sounds?: string[] };
type Selections = { artists: string[]; sounds: string[] };
const selectionSteps = ['artists', 'styles', 'playlist', 'playlist-name', 'playlist-songs', 'loading', 'ready', 'playlist-view', 'theme', 'app-icon', 'complete'];
const authenticatedSteps = ['birthday', 'gender', 'name', 'notifications', ...selectionSteps.filter(s => s !== 'complete')];
// Preserve interrupted onboarding from builds that included the language picker.
const currentStep = (step = '') => step === 'languages' ? 'playlist' : step;

// Metadata from Google/Apple (or an old account) is not a completed onboarding gate.
export function onboardingDestination(progress: Progress | null) {
  if (progress?.completed_at) return null;
  const step = currentStep(progress?.step);
  return authenticatedSteps.includes(step) ? step : 'birthday';
}

export function resumedSelections(progress: Progress | null): Selections {
  // Resetting to birthday starts a new preference pass. A legitimately interrupted
  // artist/cover/playlist screen still restores the choices the listener made.
  if (!selectionSteps.includes(currentStep(progress?.step))) return { artists: [], sounds: [] };
  return { artists: [...new Set(progress?.artists || [])], sounds: [...new Set((progress?.sounds || []).map(coverStyleId))] };
}

export function toggleSelection<T extends Selections>(draft: T, key: keyof Selections, value: string): T {
  const values = key === 'sounds' ? draft.sounds.map(coverStyleId) : draft.artists;
  const selected = key === 'sounds' ? coverStyleId(value) : value;
  return { ...draft, [key]: values.includes(selected) ? values.filter(v => v !== selected) : [...values, selected] };
}

export const ONBOARDING_FADE_MS = 260;
export const GREAT_PICKS_MIN_MS = 1800;
export const remainingPicksTime = (startedAt: number, now: number) => Math.max(0, GREAT_PICKS_MIN_MS - (now - startedAt));
