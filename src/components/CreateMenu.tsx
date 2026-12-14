import { useI18n } from '../lib/i18n';
import { createContext, useContext, useRef, useState, type ReactNode } from 'react';
import { MenuRow, Sheet } from './Sheet';
import { PlaylistComposer } from './PlaylistComposer';
import { router } from 'expo-router';
import { useCreator } from '../lib/creator';

const CreateContext = createContext<() => void>(() => {});
export function CreateProvider({ children }: { children: ReactNode }) {
  const { t } = useI18n();
  const { account } = useCreator();
  const [visible, setVisible] = useState(false);
  const [naming, setNaming] = useState(false);
  const pending = useRef<(() => void) | null>(null);
  const dismissed = () => { const action = pending.current; pending.current = null; action?.(); };
  const choose = (action: () => void) => { pending.current = action; setVisible(false);  };
  return <CreateContext.Provider value={() => setVisible(true)}>{children}<Sheet visible={visible} title={t("Create")} onClose={() => setVisible(false)} onDismiss={dismissed}>
    <MenuRow title={t("Playlist")} subtitle={t("Create a playlist with your favorite songs")} icon="musical-notes-outline" onPress={() => choose(() => setNaming(true))} />
    {account && <MenuRow title={t("Profile playlist")} subtitle={t("Publish a collection of your songs")} icon="albums-outline" onPress={() => choose(() => router.push('/creator-playlists'))} />}
    {account && <MenuRow title="Upload cover" subtitle="Publish a video from your phone" icon="cloud-upload-outline" onPress={() => choose(() => router.push('/upload-cover'))} />}
  </Sheet>{naming && <PlaylistComposer onDismiss={() => setNaming(false)} />}</CreateContext.Provider>;
}
export const useCreateMenu = () => useContext(CreateContext);
