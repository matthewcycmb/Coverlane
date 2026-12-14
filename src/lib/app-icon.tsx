import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo-modules-core';
import { APP_ICONS, appIcon, type AppIconId } from './app-icons';
import { localStorage } from './storage';

type NativeIconState = { name: string | null; supported: boolean };
const native = Platform.OS !== 'web' ? requireOptionalNativeModule<{ getState(): Promise<NativeIconState>; setIcon(name: string | null): Promise<string | null> }>('CoverlaneAppIcon') : null;
const key = 'coverlane.app-icon.v2', legacyKey = 'coverlane.app-icon.v1';
type IconState = { icon: ReturnType<typeof appIcon>; supportsHomeIcon: boolean; changing: boolean; setIcon: (id: AppIconId) => Promise<void> };
const Context = createContext<IconState | null>(null);

// The Home Screen icon belongs to this installation, so it persists across sign-outs.
export function AppIconProvider({ children }: { children: ReactNode }) {
  const [icon, setCurrent] = useState(() => appIcon(localStorage.get(key) ?? localStorage.get(legacyKey)));
  const [supportsHomeIcon, setSupported] = useState(false);
  const [changing, setChanging] = useState(false);
  const pending = useRef(false);
  const syncing = useRef<Promise<void> | null>(null);
  const commit = useCallback((id: AppIconId) => {
    const next = appIcon(id); setCurrent(next); localStorage.set(key, next.id);
  }, []);
  useEffect(() => {
    let alive = true;
    const restore = async () => {
      if (!native || pending.current) return;
      try {
        const state = await native.getState();
        if (!alive || pending.current) return;
        setSupported(state.supported);
        if (state.supported) {
          // The primary icon used to be Sky. Preserve an existing installation's
          // saved blue choice while new installations start with the new black icon.
          if (!localStorage.get(key) && state.name === null && localStorage.get(legacyKey) === 'sky') {
            await native.setIcon(appIcon('sky').nativeName);
            if (alive) commit('sky');
          } else {
            commit((APP_ICONS.find(option => option.nativeName === state.name || option.legacyNativeNames?.includes(state.name || '')) || APP_ICONS[0]).id);
          }
        }
      } catch { /* Keep the saved logo while the native app is not active. */ }
    };
    const sync = () => {
      if (!syncing.current) syncing.current = restore().finally(() => { syncing.current = null; });
      return syncing.current;
    };
    void sync();
    const listener = AppState.addEventListener('change', state => { if (state === 'active') void sync(); });
    return () => { alive = false; listener.remove(); };
  }, [commit]);
  const setIcon = useCallback(async (id: AppIconId) => {
    await syncing.current;
    if (pending.current) return;
    pending.current = true; setChanging(true);
    try {
      const next = appIcon(id);
      if (native) {
        const state = await native.getState();
        if (state.supported) await native.setIcon(next.nativeName);
      }
      commit(next.id);
    } finally { pending.current = false; setChanging(false); }
  }, [commit]);
  return <Context.Provider value={{ icon, supportsHomeIcon, changing, setIcon }}>{children}</Context.Provider>;
}
export function useAppIcon() {
  const value = useContext(Context);
  if (!value) throw new Error('AppIconProvider is missing.');
  return value;
}
