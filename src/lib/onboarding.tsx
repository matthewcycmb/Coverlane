import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useAuth } from './auth';
import { resumedSelections, toggleSelection } from './onboarding-state';
import { useI18n } from './i18n';

export { COVER_STYLES as SOUNDS } from './cover-styles';
export type Draft = { playlistName: string; playlistTracks: string[]; playlistId: string | null; email: string; password: string; birthday: string; gender: string; name: string; marketing: boolean; termsVersion: string; artists: string[]; sounds: string[]; notificationStatus: string };
const empty: Draft = { playlistName: 'Playlist 1', playlistTracks: [], playlistId: null, email: '', password: '', birthday: '', gender: '', name: '', marketing: false, termsVersion: '', artists: [], sounds: [], notificationStatus: 'undetermined' };
const Context = createContext<{ draft: Draft; update: (fields: Partial<Draft>) => void; toggle: (key: 'artists' | 'sounds', value: string) => void; reset: () => void } | null>(null);
export function OnboardingProvider({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const emptyDraft = useCallback(() => ({ ...empty, playlistName: t('Playlist 1') }), [t]);
  const [draft, setDraft] = useState<Draft>(emptyDraft); const { user, progress, progressLoading } = useAuth();
  const hydrated = useRef('');
  useEffect(() => {
    if (!user) {
      if (hydrated.current) setDraft(emptyDraft());
      hydrated.current = ''; return;
    }
    if (progressLoading) return;
    if (hydrated.current === user.id) return;
    hydrated.current = user.id;
    const m = user.user_metadata || {};
    setDraft(d => ({ ...d, password: '', email: user.email || d.email, name: String(m.display_name || m.full_name || m.name || d.name), birthday: progress?.birthday || String(m.birthday || d.birthday), gender: progress?.gender || String(m.gender || d.gender), marketing: progress?.marketing ?? (m.marketing === true), termsVersion: progress?.terms_version || String(m.terms_version || d.termsVersion), ...resumedSelections(progress), notificationStatus: progress?.notification_status || 'undetermined', playlistName: progress?.playlist_draft?.name || t('Playlist 1'), playlistTracks: progress?.playlist_draft?.tracks || [], playlistId: progress?.first_playlist_id || null }));
  }, [user, progress, progressLoading, emptyDraft, t]);
  const update = useCallback((fields: Partial<Draft>) => setDraft(d => ({ ...d, ...fields })), []);
  const toggle = useCallback((key: 'artists' | 'sounds', value: string) => setDraft(d => toggleSelection(d, key, value)), []);
  const reset = useCallback(() => setDraft(emptyDraft()), [emptyDraft]);
  const value = useMemo(() => ({ draft, update, toggle, reset }), [draft, update, toggle, reset]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function useOnboarding() { const c = useContext(Context); if (!c) throw new Error('OnboardingProvider missing'); return c; }
export function isOldEnough(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T12:00:00`), limit = new Date(); limit.setFullYear(limit.getFullYear() - 13);
  return Number.isFinite(date.getTime()) && date.getFullYear() >= 1900 && date <= limit;
}
