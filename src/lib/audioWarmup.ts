import { useCallback } from 'react';
import { Platform } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { preload, clearPreloadedSource } from 'expo-audio';
import { mediaUrl } from './api';
import { useLibrary } from './library';
import { preparedAudioUrl } from './preparedPlayback';
import { usePlayer } from './player';

// Only the focused screen's first two likely selections. Their prepared assets
// are reused by new queue items; AVPlayerItems must not cross player ownership.
export function useWarmAudio(first?: string, second?: string, username?: string | readonly string[]) {
  const { library } = useLibrary();
  const { prepareAudio } = usePlayer();
  const creators = [...new Set((typeof username === 'string' ? [username] : username || []).filter(Boolean))].slice(0, 2).join(',');
  useFocusEffect(useCallback(() => {
    if (!creators) return;
    const prepare = () => creators.split(',').forEach(prepareAudio);
    prepare();
    const timer = setInterval(prepare, 240000);
    return () => clearInterval(timer);
  }, [creators, prepareAudio]));
  const manifest = library.playback;
  useFocusEffect(useCallback(() => {
    if (Platform.OS !== 'ios') return;
    let active = true;
    const sources = [...new Set([first, second].filter((file): file is string => !!file))].map(file => preparedAudioUrl(file, manifest) || mediaUrl(file)!);
    for (const uri of sources) void preload({ uri }, { preferredForwardBufferDuration: 10 }).then(() => {
      if (!active) return clearPreloadedSource({ uri });
    }).catch(() => {});
    return () => {
      active = false;
      for (const uri of sources) void clearPreloadedSource({ uri }).catch(() => {});
    };
  }, [first, second, manifest]));
}
