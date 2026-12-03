import { createContext, useCallback, useState, type ReactNode } from 'react';
import { useFocusEffect } from 'expo-router';

export const ArtworkFocus = createContext({ active: true, epoch: 0 });

// Retained tabs and the Search screen behind a pushed profile must not keep
// downloading invisible artwork. Already displayed images stay in the cache.
export function ArtworkScope({ children }: { children: ReactNode }) {
  const [focused, setFocused] = useState({ active: false, epoch: 0 });
  useFocusEffect(useCallback(() => {
    setFocused(value => ({ active: true, epoch: value.epoch + 1 }));
    return () => setFocused(value => ({ ...value, active: false }));
  }, []));
  return <ArtworkFocus.Provider value={focused}>{children}</ArtworkFocus.Provider>;
}
