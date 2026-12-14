import { useI18n } from '../lib/i18n';
import { meetsImportMinimum, withCreatorPolicy } from '../../supabase/functions/_shared/catalog.mjs';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import { Button, Icon, IconButton, Message, useTheme } from '../components/ui';
import { SongCover } from '../components/SongCover';
import { Sheet, MenuRow } from '../components/Sheet';
import { useCreator } from '../lib/creator';
import { useLibrary } from '../lib/library';
import { usePlayer } from '../lib/player';
import type { Track } from '../lib/types';
import { creatorSongOrders, sortCreatorSongs, type CreatorSongOrder } from '../lib/creator-song-order';

export default function CreatorStudio() {
  const { t, locale, errorText } = useI18n();
  const { colors, s } = useTheme(); const creator = useCreator(); const { refresh } = useLibrary(); const player = usePlayer();
  const { trackId } = useLocalSearchParams<{ trackId?: string }>();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [order, setOrder] = useState<CreatorSongOrder>('newest');
  const [refreshing, setRefreshing] = useState(false), [refreshed, setRefreshed] = useState(false);
  const refreshWorking = useRef(false), alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const [filter, setFilter] = useState<'pending' | 'published' | 'hidden'>('pending'); const [selected, setSelected] = useState<Track | undefined>(() => creator.account?.profile.tracks.find(t => t.id === trackId)); const [error, setError] = useState(''); const [busy, setBusy] = useState(false);
  const artist = creator.account?.profile;
  const tracks = useMemo(() => {
    const matching = (artist?.tracks || []).filter(track => {
      const section = track.publication?.status === 'published' && !meetsImportMinimum(withCreatorPolicy(track, artist?.username)) ? 'pending' : track.publication?.status || 'published';
      return section === filter;
    });
    return filter === 'published' ? sortCreatorSongs(matching, order) : matching;
  }, [artist, filter, order]);
  const change = async (status: 'published' | 'hidden' | 'pending' | 'deleted') => {
    if (!selected || busy) return; setBusy(true); setError('');
    try { await creator.manageTrack(selected.id, status); await refresh(); setSelected(undefined); setConfirmDelete(false); } catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  };
  const refreshStatus = async () => {
    if (refreshWorking.current || busy) return;
    refreshWorking.current = true; setRefreshing(true); setRefreshed(false); setError('');
    try {
      await creator.refresh();
      if (alive.current) setRefreshed(true);
    } catch (cause) {
      if (alive.current) setError(errorText(cause));
    } finally {
      refreshWorking.current = false;
      if (alive.current) setRefreshing(false);
    }
  };
  return <SafeAreaView style={s.screen}><ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={[s.content, { gap: 20, paddingBottom: 48 }]}>
    <View style={[s.navigationRow, { gap: 8 }]}><IconButton name="chevron-back" label={t("Back from creator studio")} onPress={() => router.back()} /><Text style={[s.heading, { fontSize: 24 }]}>{t("Manage songs")}</Text></View>
    {!artist ? <><Message>{t("Choose a creator assigned to your Coverlane account to manage songs.")}</Message><Button title={t("Creator accounts")} onPress={() => router.push('/creator-accounts')} /></> : <>
      <Button title="Upload cover" icon="cloud-upload-outline" onPress={() => router.push('/upload-cover')} />
      <Button title="Your uploads" secondary onPress={() => router.push('/cover-uploads')} />
      <Text style={s.body}>{t(artist.sync?.enabled ? artist.sync.mode === 'auto_songs' ? 'Automatic checks are on. Eligible Reels of at least 20 seconds publish automatically.' : 'Automatic checks are on. New Reels wait for approval.' : 'Automatic checks are off.')}</Text>
      {!!artist.sync?.lastCheckedAt && <Text style={s.body}>{t('Last checked {date}', { date: new Date(artist.sync.lastCheckedAt).toLocaleString(locale) })}</Text>}
      {artist.sync?.state === 'needs_attention' && <Message error>{errorText(artist.sync.message, 'The import service needs attention.')}</Message>}
      <View style={[s.row, { gap: 8 }]}>{(['pending', 'published', 'hidden'] as const).map(key => <Pressable key={key} accessibilityRole="button" accessibilityLabel={t(key === 'pending' ? 'Show pending songs' : key === 'published' ? 'Show published songs' : 'Show hidden songs')} onPress={() => setFilter(key)} style={{ padding: 12, borderRadius: 20, backgroundColor: key === filter ? colors.elevated : colors.card }}><Text style={{ color: colors.text }}>{t(key === 'pending' ? 'Review' : key === 'published' ? 'Published' : 'Hidden')}</Text></Pressable>)}</View>
      {filter === 'published' && <View style={{ gap: 8 }}>
        <Text style={[s.body, { fontSize: 12 }]}>{t("Sort by")}</Text>
        <View style={[s.row, { gap: 8, flexWrap: 'wrap' }]}>{creatorSongOrders.map(option => <Pressable key={option.value} accessibilityRole="button" accessibilityLabel={t('Sort songs by {order}', { order: t(option.label) })} accessibilityState={{ selected: order === option.value }} onPress={() => setOrder(option.value)} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 22, backgroundColor: order === option.value ? colors.accent : colors.card }}><Text style={{ fontSize: 14, fontWeight: '600', color: order === option.value ? colors.onAccent : colors.text }}>{t(option.label)}</Text></Pressable>)}</View>
      </View>}
      {!!error && <Message error>{error}</Message>}
      {!tracks.length && <Text style={s.body}>{t("No songs in this section.")}</Text>}
      {tracks.map(track => <View key={track.id} style={[s.row, { gap: 12 }]}><Pressable accessibilityRole="button" accessibilityLabel={t('Preview {title}', { title: track.title })} onPress={() => player.play({ ...artist, tracks }, tracks.findIndex(t => t.id === track.id))} style={[s.row, { gap: 12, flex: 1 }]}><SongCover track={track} size={48} /><View style={{ flex: 1 }}><Text numberOfLines={1} style={{ color: player.track?.id === track.id ? colors.accent : colors.text, fontSize: 16 }}>{track.title}</Text><Text numberOfLines={2} style={[s.body, { fontSize: 12 }]}>{t(!meetsImportMinimum(withCreatorPolicy(track, artist.username)) ? 'Does not meet this profile’s duration or engagement requirements' : track.publication?.reason || 'Published song')}</Text></View><Icon name="play" size={16} /></Pressable><IconButton name="ellipsis-horizontal" label={t('Manage {title}', { title: track.title })} onPress={() => { setConfirmDelete(false); setSelected(track); }} /></View>)}
      <Button title={t(refreshing ? 'Refreshing…' : 'Refresh status')} secondary disabled={refreshing || busy} onPress={() => void refreshStatus()} />
      {refreshed && <Text accessibilityLiveRegion="polite" style={s.body}>{t('Song status is up to date.')}</Text>}
      <Text style={[s.body, { fontSize: 12 }]}>{t('Refresh reloads saved song status. New Instagram Reels are checked by the automatic import service.')}</Text>
    </>}
  </ScrollView><Sheet visible={!!selected} title={selected?.title || t('Song')} onClose={() => { if (!busy) { setSelected(undefined); setConfirmDelete(false); } }}><Text style={[s.body, { marginBottom: 12 }]}>{t(confirmDelete ? 'Delete this song from Coverlane and your public playlists? Automatic imports will not bring it back. Your original video stays unchanged.' : (selected?.source === 'upload' ? 'This cover was uploaded by you. You can hide or delete it at any time.' : artist?.username === '_bloodydrums_' ? 'Publish videos with at least 20 seconds of audio.' : 'Publish videos with at least 1,000 verified likes and 20 seconds of audio.'))}</Text>{busy ? <Text style={s.body}>{t("Saving…")}</Text> : confirmDelete ? <MenuRow title={t("Delete from Coverlane")} icon="trash-outline" onPress={() => void change('deleted')} /> : <>{selected && meetsImportMinimum(withCreatorPolicy(selected, artist?.username)) && <MenuRow title={t("Approve and publish song")} icon="checkmark-circle-outline" onPress={() => void change('published')} />}<MenuRow title={t("Hide from my profile")} icon="eye-off-outline" onPress={() => void change('hidden')} /><MenuRow title={t("Delete song")} icon="trash-outline" onPress={() => setConfirmDelete(true)} /></>}{!!error && <Message error>{error}</Message>}</Sheet></SafeAreaView>;
}
