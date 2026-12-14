import { useI18n } from '../lib/i18n';
import { CollectionArtwork } from '../components/CollectionArtwork';
import { ISLAND_DOCK_HEIGHT } from '../lib/islandcn';
import { useState } from 'react';
import { Image, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { Button, IconButton, Message, useTheme } from '../components/ui';
import { Sheet, MenuRow, useMenuAction } from '../components/Sheet';
import { usePreferences } from '../lib/preferences';
import { useCollections, type Collection } from '../lib/collections';
import { useCreateMenu } from '../components/CreateMenu';
import { useCreator } from '../lib/creator';
import ArtistScreen from './ArtistScreen';
import { ArtworkScope } from '../components/ArtworkScope';

export default function OwnProfileScreen() {
  const { account, profileReady } = useCreator();
  if (!profileReady) return <RestoringCreatorProfile />;
  return account ? <ArtistScreen ownedArtist={account.profile} /> : <ArtworkScope><ListenerProfile /></ArtworkScope>;
}
function RestoringCreatorProfile() {
  const { t, errorText } = useI18n();
  const { s } = useTheme(); const { accessError, refreshAccess } = useCreator();
  const [retrying, setRetrying] = useState(false);
  return <View testID="creator-profile-restoring" style={[s.screen, s.content, { justifyContent: 'center', gap: 16, paddingBottom: 175 }]}>
    {accessError ? <><Message error>{t("Couldn’t open your creator profile. {error}", { error: errorText(accessError) })}</Message><Button title={t(retrying ? 'Opening profile…' : 'Try again')} disabled={retrying} onPress={() => { setRetrying(true); void refreshAccess().finally(() => setRetrying(false)); }} /><Button title={t("Creator accounts")} secondary onPress={() => router.push('/creator-accounts')} /></> : <Text style={[s.body, { textAlign: 'center' }]}>{t("Opening your profile…")}</Text>}
  </View>;
}
function ListenerProfile() {
  const { t } = useI18n();
  const { colors, s } = useTheme(); const { preferences } = usePreferences();
  const collections = useCollections(); const insets = useSafeAreaInsets(); const create = useCreateMenu();
  const [managing, setManaging] = useState(false); const [selected, setSelected] = useState<Collection>();
  const menuAction = useMenuAction(() => setSelected(undefined));
  const open = (id: string) => router.push({ pathname: '/(tabs)/(profile)/collection/[id]', params: { id } });
  return <View style={s.screen} testID="own-profile"><ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: 175 }}>
    <LinearGradient testID="profile-banner" colors={[colors.player, colors.card]} style={{ height: 150 + insets.top + ISLAND_DOCK_HEIGHT }}>
      {preferences.banner && <Image testID="profile-banner-photo" source={{ uri: preferences.banner }} style={{ position: 'absolute', width: '100%', height: '100%' }} />}
    </LinearGradient>
    <View style={[s.content, { gap: 22, paddingTop: 18, backgroundColor: colors.bg }]}>
      <View style={[s.row, { gap: 18 }]}>
        <Pressable accessibilityRole="button" accessibilityLabel={t("Edit profile photo")} onPress={() => router.push('/edit-profile')} style={{ width: 94, height: 94, borderRadius: 47, backgroundColor: colors.accent, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>{preferences.avatar ? <Image testID="profile-avatar-photo" source={{ uri: preferences.avatar }} style={{ width: '100%', height: '100%' }} /> : <Text style={{ fontSize: 46, color: colors.onAccent }}>{preferences.name.charAt(0).toUpperCase()}</Text>}</Pressable>
        <View style={{ flex: 1, gap: 6 }}><Text style={{ color: colors.text, fontSize: 24, fontWeight: '700', letterSpacing: -0.5 }}>{preferences.name}</Text><Text style={s.body}>{t(collections.playlists.length === 1 ? '{following} following · {count} playlist' : '{following} following · {count} playlists', { following: collections.follows.length, count: collections.playlists.length })}</Text></View>
      </View>
      {!!preferences.bio && <Text style={{ color: colors.text, fontSize: 15, lineHeight: 22 }}>{preferences.bio}</Text>}
      <View style={[s.row, { gap: 12 }]}><Button title={t("Edit")} secondary onPress={() => router.push('/edit-profile')} style={{ minHeight: 34, paddingHorizontal: 18 }} /><IconButton name="settings-outline" label={t("Profile settings")} glass={false} onPress={() => router.push('/settings')} /><IconButton name="time-outline" label={t("Recent listening")} glass={false} onPress={() => router.push('/recents')} /></View>
      <Button title={t("Creator accounts")} secondary onPress={() => router.push('/creator-accounts')} />
      <View style={[s.row, { justifyContent: 'space-between', marginTop: 12 }]}><Text style={{ fontSize: 22, color: colors.text, fontWeight: '700' }}>{t("Playlists")}</Text><Button title={t(managing ? 'Done' : 'Manage')} icon={managing ? 'checkmark' : 'pencil-outline'} secondary onPress={() => setManaging(!managing)} style={{ minHeight: 34, paddingHorizontal: 12 }} /></View>
      {collections.playlists.map(collection => <View key={collection.id} style={[s.row, { gap: 12 }]}><Pressable accessibilityRole="button" accessibilityLabel={t("Open profile playlist {name}", { name: collection.system === 'liked' ? t('Liked Songs') : collection.name })} onPress={() => open(collection.id)} style={[s.row, { flex: 1, gap: 12 }]}>
        <CollectionArtwork collection={collection} fallback={collections.resolve(collection).tracks[0]?.artwork} size={48} />
        <View style={{ flex: 1, gap: 5 }}><Text numberOfLines={1} style={{ color: colors.text, fontSize: 16 }}>{collection.system === 'liked' ? t('Liked Songs') : collection.name}</Text><Text numberOfLines={1} style={s.body}>{t("{count} songs · {name}", { count: collection.tracks.length, name: preferences.name })}</Text></View>
      </Pressable><IconButton name={managing ? 'pencil-outline' : 'ellipsis-horizontal'} label={t("Options for playlist {name}", { name: collection.system === 'liked' ? t('Liked Songs') : collection.name })} glass={false} onPress={() => setSelected(collection)} /></View>)}
      {managing && <Button title={t("Create playlist")} icon="add" secondary onPress={create} />}
    </View>
  </ScrollView><Sheet visible={!!selected} title={selected?.system === 'liked' ? t('Liked Songs') : selected?.name || t('Playlist')} onClose={() => setSelected(undefined)} onDismiss={menuAction.dismissed}><MenuRow title={t("Open playlist")} icon="musical-notes-outline" onPress={() => selected && menuAction.choose(() => open(selected.id))} />{selected?.system !== 'liked' && <MenuRow title={t("Rename playlist")} icon="pencil-outline" onPress={() => selected && menuAction.choose(() => router.push({ pathname: '/new-playlist', params: { id: selected.id } }))} />}<MenuRow title={t("Manage songs")} icon="list-outline" onPress={() => selected && menuAction.choose(() => open(selected.id))} /></Sheet></View>;
}
