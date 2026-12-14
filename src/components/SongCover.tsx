import { useCallback, useContext, useEffect, useState } from 'react';
import { AppState, View, type StyleProp, type ViewStyle } from 'react-native';
import { useFocusEffect } from 'expo-router';
import MotionCover from './MotionCover';
import { Artwork } from './ui';
import { usePlayer } from '../lib/player';
import { useLibrary } from '../lib/library';
import { mediaUrl } from '../lib/api';
import type { Track } from '../lib/types';
import { PlayerPresentationContext } from '../lib/playerPresentation';
import { currentTrack } from '../lib/catalog';
import type { ArtworkPriority } from '../lib/artwork-queue';

// Inactive rows use the poster. Only visible, selected covers create a video decoder.
// The retained MP4 has no audio track; Now Playing belongs exclusively to expo-audio.
export function SongCover({ track, size = 52, style, preview = false, visible = true, artworkPriority = 'normal', loadArtwork = true }: { track: Track; size?: number; style?: StyleProp<ViewStyle>; preview?: boolean; visible?: boolean; artworkPriority?: ArtworkPriority; loadArtwork?: boolean }) {
  const audio = usePlayer(); const [focused, setFocused] = useState(false);
  const presentationReady = useContext(PlayerPresentationContext);
  const [foreground, setForeground] = useState(AppState.currentState === 'active');
  useFocusEffect(useCallback(() => { setFocused(true); return () => setFocused(false); }, []));
  useEffect(() => { const sub = AppState.addEventListener('change', state => setForeground(state === 'active')); return () => sub.remove(); }, []);
  const { library } = useLibrary();
  const current = currentTrack(library.playlists, track, audio.artist?.username);
  const videoFile = current.video;
  const selected = audio.track?.id === track.id && (!track.creatorUsername || track.creatorUsername === audio.artist?.username);
  const audioBusy = audio.playbackRequested && (!audio.status.isLoaded || audio.status.isBuffering);
  return <View testID="song-cover" style={[{ width: size, height: size, borderRadius: 7, overflow: 'hidden' }, style]}>
    <Artwork file={current.artwork} size={size} priority={selected || preview ? 'high' : artworkPriority} enabled={loadArtwork} style={{ borderRadius: 0 }} />
    {videoFile && !(selected && audio.status.didJustFinish) && !audioBusy && visible && focused && foreground && (selected || preview) && <MotionCover key={videoFile} source={mediaUrl(videoFile)!} playing={selected ? audio.status.playing : preview} seconds={selected ? audio.status.currentTime : undefined} visible={presentationReady} priority={size} />}
  </View>;
}
