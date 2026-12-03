import { createContext, useContext, useRef, useState, type ReactNode } from 'react';
import { MenuRow, Sheet } from './Sheet';
import { PlaylistComposer } from './PlaylistComposer';
import { router } from 'expo-router';
import { useCreator } from '../lib/creator';

const CreateContext = createContext<() => void>(() => {});
export function CreateProvider({ children }: { children: ReactNode }) {
  const { account } = useCreator();
  const [visible, setVisible] = useState(false);
  const [naming, setNaming] = useState(false);
  const pending = useRef<(() => void) | null>(null);
  const dismissed = () => { const action = pending.current; pending.current = null; action?.(); };
  const choose = (action: () => void) => { pending.current = action; setVisible(false);  };
  return <CreateContext.Provider value={() => setVisible(true)}>{children}<Sheet visible={visible} title="Create" onClose={() => setVisible(false)} onDismiss={dismissed}>
    <MenuRow title="Playlist" subtitle="Create a playlist with your favorite songs" icon="musical-notes-outline" onPress={() => choose(() => setNaming(true))} />
    {account && <MenuRow title="Profile playlist" subtitle="Publish a collection of your songs" icon="albums-outline" onPress={() => choose(() => router.push('/creator-playlists'))} />}
  </Sheet>{naming && <PlaylistComposer onDismiss={() => setNaming(false)} />}</CreateContext.Provider>;
}
export const useCreateMenu = () => useContext(CreateContext);
