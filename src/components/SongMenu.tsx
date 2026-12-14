import { useI18n } from '../lib/i18n';
import { useCreator } from '../lib/creator';
import { SongCover } from './SongCover';
import { useRef } from 'react';
import { Linking, Text, View } from 'react-native';
import { router } from 'expo-router';
import { MenuRow, Sheet } from './Sheet';
import { useTheme } from './ui';
import { useCollections, LIKED_SONGS_ID, trackKey, trackRef } from '../lib/collections';
import { usePlayer } from '../lib/player';
import type { Playlist, Track } from '../lib/types';
import { useTaste } from '../lib/taste';

export function SongMenu({ track, artist, onClose }: { track?: Track; artist: Playlist; onClose: () => void }) {
  const { t } = useI18n();
  const { colors, s } = useTheme();
  const player = usePlayer();
  const { hide } = useTaste();
  const { account } = useCreator();
  const collections = useCollections();
  const ref = track ? trackRef(artist, track) : undefined;
  const liked = ref && collections.playlists.find(p => p.id === LIKED_SONGS_ID)?.tracks.some(t => trackKey(t) === trackKey(ref));
  const pending = useRef<(() => void) | null>(null);
  const dismissed = () => { const action = pending.current; pending.current = null; action?.(); };
  const choose = (action: () => void) => { pending.current = action; onClose();  };
  return <Sheet visible={!!track} title={t("Song")} onClose={onClose} onDismiss={dismissed}>{track && <>
    <View style={[s.row, { gap: 12, paddingBottom: 16 }]}><SongCover track={track} size={48} /><View style={{ flex: 1, gap: 4 }}><Text style={{ color: colors.text, fontSize: 16 }} numberOfLines={2}>{track.title}</Text><Text style={s.body}>{artist.name}</Text></View></View>
    <MenuRow title={t("Play now")} icon="play-outline" onPress={() => choose(() => player.play(artist, artist.tracks.findIndex(t => t.id === track.id)))} />
    <MenuRow title={t(liked ? 'Remove from Liked Songs' : 'Add to Liked Songs')} icon={liked ? 'checkmark-circle' : 'add-circle-outline'} onPress={() => { if (ref) { if (liked) collections.removeTrack(LIKED_SONGS_ID, ref); else collections.addTrack(LIKED_SONGS_ID, ref); } onClose(); }} />
    <MenuRow title={t("Add to playlist")} icon="add-circle-outline" onPress={() => choose(() => router.push({ pathname: '/save-to-playlist', params: { username: track.creatorUsername || artist.username, trackId: track.id } }))} />
    <MenuRow title={t("Not interested")} icon="remove-circle-outline" onPress={() => { hide(`${track.creatorUsername || artist.username}/${track.id}`); onClose(); }} />
    {account?.username === (track.creatorUsername || artist.username) && <MenuRow title={t("Manage my song")} icon="options-outline" onPress={() => choose(() => router.push({ pathname: '/creator-studio', params: { trackId: track.id } }))} />}
    <MenuRow title={t("Share song")} icon="share-outline" onPress={() => choose(() => router.push({ pathname: '/share-song', params: { username: track.creatorUsername || artist.username, trackId: track.id } }))} />
    <MenuRow title={t(track.sourceUrl.startsWith('https://www.tiktok.com/') ? 'Open original TikTok' : 'Open original Reel')} icon={track.sourceUrl.startsWith('https://www.tiktok.com/') ? 'logo-tiktok' : 'logo-instagram'} onPress={() => choose(() => { void Linking.openURL(track.sourceUrl); })} />
  </>}</Sheet>;
}
