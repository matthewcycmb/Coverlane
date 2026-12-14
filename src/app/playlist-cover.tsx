import { useI18n } from '../lib/i18n';
import { useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router, useLocalSearchParams } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { Button, Icon, IconButton, Message, useTheme } from '../components/ui';
import { CollectionArtwork } from '../components/CollectionArtwork';
import { useCollections } from '../lib/collections';
import { COVER_PALETTES, COVER_SYMBOLS, type CoverArt } from '../lib/playlist-cover';

export default function PlaylistCover() {
  const { t, errorText } = useI18n();
  const { id } = useLocalSearchParams<{ id: string }>();
  const collections = useCollections(), { colors, s } = useTheme();
  const collection = collections.playlists.find(p => p.id === id);
  const { width, height } = useWindowDimensions();
  const size = Math.min(width - 64, height * 0.43, 360);
  const [mode, setMode] = useState<'view' | 'design' | 'photo'>('view');
  const [art, setArt] = useState<CoverArt>(collection?.coverArt || { color: COVER_PALETTES[0], symbol: 'musical-notes', title: collection?.name.slice(0, 60) || '' });
  const [photo, setPhoto] = useState<{ base64: string; mime: string; uri: string }>();
  const [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const running = useRef(false);
  const perform = async (action: () => Promise<void>) => {
    if (running.current) return; running.current = true; setBusy(true); setError('');
    try { await action(); } catch (e) { setError(errorText(e, 'Could not save your cover. Try again.')); }
    finally { running.current = false; setBusy(false); }
  };
  const choosePhoto = () => perform(async () => {
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.7, base64: true });
    if (result.canceled) return;
    const asset = result.assets[0];
    if (!asset.base64) throw new Error(t('Could not read that photo. Please choose another image.'));
    if (asset.base64.length > 2796204) throw new Error(t('Choose a photo smaller than 2 MB.'));
    setPhoto({ uri: asset.uri, base64: asset.base64, mime: asset.mimeType || 'image/jpeg' }); setMode('photo');
  });
  if (!collection || collection.system === 'liked') return <SafeAreaView style={s.screen}><IconButton name="close" label={t("Close cover editor")} onPress={() => router.back()} /><Message>{t("This cover cannot be edited.")}</Message></SafeAreaView>;
  const preview = mode === 'design' ? { coverArt: art } : mode === 'photo' ? { coverImage: photo?.uri } : collection;
  const save = () => perform(async () => { await collections.saveCover(id, mode === 'design' ? { art } : { photo }); router.back(); });
  return <SafeAreaView style={[s.screen, { backgroundColor: colors.card }]}><KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <View style={[s.row, s.content, { justifyContent: 'space-between', height: 56 }]}><IconButton name="close" label={t("Close cover editor")} disabled={busy} onPress={() => router.back()} />{mode !== 'view' && <Button title={t("Save cover")} disabled={busy} onPress={() => void save()} />}</View>
    <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, justifyContent: 'space-evenly', alignItems: 'center', padding: 24, gap: 28 }}>
      <CollectionArtwork collection={preview} fallback={mode === 'view' ? collections.resolve(collection).tracks[0]?.artwork : null} size={size} />
      {!!error && <Message error>{error}</Message>}
      {mode === 'design' ? <View style={{ width: '100%', maxWidth: 360, gap: 18 }}>
        <TextInput accessibilityLabel={t("Cover artwork title")} value={art.title} onChangeText={title => setArt(a => ({ ...a, title }))} maxLength={60} style={s.input} placeholder={t("Cover title")} placeholderTextColor={colors.muted} />
        <View style={[s.row, { justifyContent: 'space-between' }]}>{COVER_PALETTES.map(color => <Pressable key={color} accessibilityRole="radio" accessibilityLabel={t("Cover color {color}", { color })} accessibilityState={{ selected: art.color === color }} onPress={() => setArt(a => ({ ...a, color }))} style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: color, alignItems: 'center', justifyContent: 'center', borderWidth: art.color === color ? 2 : 0, borderColor: '#fff' }}>{art.color === color && <Icon name="checkmark" color="#fff" size={20} />}</Pressable>)}</View>
        <View style={[s.row, { justifyContent: 'space-between' }]}>{COVER_SYMBOLS.map(symbol => <IconButton key={symbol} name={symbol} label={t("Cover symbol {symbol}", { symbol: t(({ 'musical-notes': 'Musical notes', heart: 'Heart', moon: 'Moon', sparkles: 'Sparkles', headset: 'Headphones' } as const)[symbol]) })} color={art.symbol === symbol ? colors.accent : colors.text} onPress={() => setArt(a => ({ ...a, symbol }))} />)}</View>
        <Button title={t("Change cover image")} secondary disabled={busy} onPress={() => void choosePhoto()} />
      </View> : <View style={{ alignItems: 'center', gap: 22 }}>
        <Button title={t("Create cover art")} secondary disabled={busy} onPress={() => setMode('design')} />
        <Pressable accessibilityRole="button" disabled={busy} onPress={() => void choosePhoto()} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: colors.text, fontSize: 20, fontWeight: '700' }}>{t("Change cover image")}</Text></Pressable>
        {!!(collection.coverPath || collection.coverArt) && <Pressable accessibilityRole="button" disabled={busy} onPress={() => void perform(async () => { await collections.saveCover(id, null); router.back(); })} style={{ padding: 12 }}><Text style={{ color: colors.muted, fontSize: 15 }}>{t("Remove custom cover")}</Text></Pressable>}
      </View>}
    </ScrollView>
  </KeyboardAvoidingView></SafeAreaView>;
}
