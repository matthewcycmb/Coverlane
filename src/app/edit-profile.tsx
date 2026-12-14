import { useI18n } from '../lib/i18n';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { File, Paths } from 'expo-file-system';
import { Button, Icon, IconButton, Message, useTheme } from '../components/ui';
import { useCreator } from '../lib/creator';
import { useLibrary } from '../lib/library';
import { usePreferences } from '../lib/preferences';
import { useAuth } from '../lib/auth';
import { BannerCropper } from '../components/BannerCropper';
import { ISLAND_DOCK_HEIGHT } from '../lib/islandcn';

export default function EditProfile() {
  const { profileReady } = useCreator(), { t } = useI18n(), { s } = useTheme();
  if (!profileReady) return <SafeAreaView style={s.screen}><IconButton name="close" label={t('Cancel profile edits')} onPress={() => router.back()} /><Message>{t('Opening your profile…')}</Message></SafeAreaView>;
  return <ProfileEditor />;
}
function ProfileEditor() {
  const { t, errorText } = useI18n();
  const { colors, s } = useTheme();
  const { preferences, updateProfile } = usePreferences();
  const creator = useCreator(); const { refresh } = useLibrary(); const owned = creator.account?.profile;
  const { user } = useAuth();
  const { width } = useWindowDimensions(), insets = useSafeAreaInsets();
  const bannerAspect = width / (owned ? Math.min(width * 0.62, 290) : 150 + insets.top + ISLAND_DOCK_HEIGHT);
  const [editingIdentity] = useState(() => `${user?.id}:${owned?.username || 'listener'}`);
  const accountChanged = editingIdentity !== `${user?.id}:${owned?.username || 'listener'}`;
  const currentIdentity = useRef(editingIdentity), mounted = useRef(true);
  useLayoutEffect(() => { currentIdentity.current = `${user?.id}:${owned?.username || 'listener'}`; }, [user?.id, owned?.username]);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const stillEditing = () => mounted.current && currentIdentity.current === editingIdentity;
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState(owned?.name || preferences.name); const [bio, setBio] = useState(owned ? owned.biography || '' : preferences.bio);
  const [avatar, setAvatar] = useState(owned ? owned.avatar : preferences.avatar); const [banner, setBanner] = useState(owned ? owned.banner || null : preferences.banner);
  const [playlistName, setPlaylistName] = useState(owned?.playlistName || owned?.name || '');
  const [error, setError] = useState(''); const [picking, setPicking] = useState(false);
  const [crop, setCrop] = useState<string | null>(null);
  const pick = async (kind: 'avatar' | 'banner') => {
    if (picking || accountChanged) return;
    setPicking(true); setError('');
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: kind === 'avatar', aspect: [1, 1], quality: kind === 'banner' ? 1 : 0.8, base64: kind === 'avatar' && (!!owned || Platform.OS === 'web') });
      if (result.canceled || !stillEditing()) return;
      const asset = result.assets[0]; let uri = asset.uri;
      if (kind === 'banner') { setCrop(uri); return; }
      if (owned) uri = await creator.uploadPhoto(asset.base64 || '');
      else if (Platform.OS === 'web') uri = `data:${asset.mimeType || 'image/jpeg'};base64,${asset.base64}`;
      else {
        const ext = asset.uri.split('.').pop()?.replace(/[^a-zA-Z0-9]/g, '') || 'jpg';
        const saved = new File(Paths.document, `profile-${kind}-${Date.now()}.${ext}`);
        await new File(asset.uri).copy(saved); uri = saved.uri;
      }
      if (stillEditing()) setAvatar(uri);
    } catch { setError(t('Could not open that photo. Please choose another image.')); }
    finally { setPicking(false); }
  };
  const saveBanner = async (base64: string) => {
    if (!stillEditing()) throw new Error(t('Your creator access or account changed. Close this editor and choose your account again.'));
    setPicking(true);
    try {
      let uri: string;
      if (owned) uri = await creator.uploadPhoto(base64);
      else if (Platform.OS === 'web') uri = `data:image/jpeg;base64,${base64}`;
      else {
        const saved = new File(Paths.document, `profile-banner-${Date.now()}.jpg`);
        await saved.write(base64, { encoding: 'base64' }); uri = saved.uri;
      }
      if (stillEditing()) { setBanner(uri); setCrop(null); }
    } finally { if (mounted.current) setPicking(false); }
  };
  const photo = (uri: string) => owned ? creator.photoUrl(uri) : uri;
  const save = async () => {
    if (saving || accountChanged) return; setSaving(true); setError('');
    try {
      if (owned) { await creator.updateProfile({ name, biography: bio, avatar, banner, playlistName }); await refresh(); }
      else await updateProfile({ name, bio, avatar, banner });
      router.back();
    } catch (e) { setError(errorText(e)); }
    finally { setSaving(false); }
  };
  return <SafeAreaView style={s.screen}><KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <View style={[s.row, s.content, { justifyContent: 'space-between', minHeight: 56 }]}><IconButton name="close" label={t("Cancel profile edits")} onPress={() => router.back()} /><Text style={{ color: colors.text, fontSize: 18, fontWeight: '700' }}>{t("Edit profile")}</Text><View style={{ width: 44 }} /></View>
    <ScrollView keyboardDismissMode="on-drag" keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={[s.content, { gap: 20, paddingBottom: 40 }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={t("Choose banner photo")} disabled={picking || accountChanged} onPress={() => void pick('banner')} style={{ aspectRatio: bannerAspect, backgroundColor: colors.player, borderRadius: 16, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
        <LinearGradient colors={[colors.player, colors.card]} style={StyleSheet.absoluteFill} />
        {banner && <Image source={{ uri: photo(banner) }} style={StyleSheet.absoluteFill} />}
        <View style={{ padding: 12, borderRadius: 24, backgroundColor: colors.accent }}><Icon name="camera-outline" color={colors.onAccent} /></View>
        <Text style={{ color: banner ? '#fff' : colors.text, backgroundColor: banner ? '#0009' : 'transparent', marginTop: 6, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 }}>{t("Change banner")}</Text>
      </Pressable>
      {!!banner && <Button title={t('Adjust banner crop')} secondary disabled={picking || accountChanged} onPress={() => setCrop(photo(banner) || null)} />}
      <Pressable accessibilityRole="button" accessibilityLabel={t("Choose profile photo")} disabled={picking} onPress={() => void pick('avatar')} style={{ alignSelf: 'center', alignItems: 'center', gap: 8 }}><View style={{ width: 90, height: 90, borderRadius: 45, backgroundColor: colors.accent, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>{avatar ? <Image source={{ uri: photo(avatar) }} style={{ width: 90, height: 90 }} /> : <Icon name="camera-outline" color={colors.onAccent} size={30} />}</View><Text style={{ color: colors.accent }}>{t("Change photo")}</Text></Pressable>
      {error ? <Message error>{error}</Message> : null}
      {accountChanged && <Message error>{t("Your creator access or account changed. Close this editor and choose your account again.")}</Message>}
      <View style={{ gap: 8 }}><Text style={s.body}>{t("Name")}</Text><TextInput accessibilityLabel={t("Profile name")} value={name} onChangeText={setName} maxLength={60} style={s.input} selectionColor={colors.accent} /></View>
      {owned && <View style={{ gap: 8 }}><Text style={s.body}>{t("Main playlist name")}</Text><TextInput accessibilityLabel={t("Main playlist name")} value={playlistName} onChangeText={setPlaylistName} maxLength={100} style={s.input} /></View>}
      <View style={{ gap: 8 }}><Text style={s.body}>{t("Bio")}</Text><TextInput accessibilityLabel={t("Profile bio")} value={bio} onChangeText={setBio} maxLength={300} multiline style={[s.input, { minHeight: 112, paddingTop: 16, textAlignVertical: 'top' }]} selectionColor={colors.accent} /><Text style={[s.body, { textAlign: 'right', fontSize: 12 }]}>{bio.length}/300</Text></View>
      <Button title={t("Save profile")} disabled={accountChanged || !name.trim() || picking || saving} onPress={() => void save()} />
    </ScrollView>
  </KeyboardAvoidingView>{crop && !accountChanged && <BannerCropper key={crop} uri={crop} aspect={bannerAspect} onCancel={() => setCrop(null)} onSave={saveBanner} />}</SafeAreaView>;
}
