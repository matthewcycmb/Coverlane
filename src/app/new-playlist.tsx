import { useI18n } from '../lib/i18n';
import { useRef, useState } from 'react';
import { Keyboard, KeyboardAvoidingView, Platform, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { Button, IconButton, useTheme } from '../components/ui';
import { useCollections } from '../lib/collections';

export default function NewPlaylist() {
  const { t } = useI18n();
  const { colors } = useTheme();
  const { id, username, trackId } = useLocalSearchParams<{ id?: string; username?: string; trackId?: string }>();
  const collections = useCollections();
  const current = collections.playlists.find(p => p.id === id);
  const [name, setName] = useState(current?.name || t("My playlist #{count}", { count: collections.playlists.filter(p => p.system !== 'liked').length + 1 }));
  const committed = useRef(false);
  const save = () => {
    if (!name.trim() || committed.current) return;
    committed.current = true; Keyboard.dismiss();
    if (current) { collections.rename(current.id, name); router.back(); return; }
    const created = collections.create(name, username && trackId ? [{ username, trackId }] : []);
    if (username && trackId) { router.back(); return; }
    router.dismissTo({ pathname: '/(tabs)/(library)/collection/[id]', params: { id: created } });
  };
  return <LinearGradient colors={['#505050', '#121212']} style={{ flex: 1 }}><SafeAreaView style={{ flex: 1 }}><KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
    <View style={{ alignItems: 'flex-end', padding: 16 }}><IconButton name="close" label={t("Cancel playlist name")} onPress={() => router.back()} /></View>
    <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 24, paddingBottom: 60, gap: 28 }}>
      <Text style={{ color: colors.text, fontSize: 17, fontWeight: '700' }}>{t(current ? 'Change playlist name' : 'Give your playlist a name')}</Text>
      <TextInput accessibilityLabel={t("Playlist name")} value={name} onChangeText={setName} maxLength={100} autoFocus selectTextOnFocus returnKeyType="done" onSubmitEditing={save} selectionColor="#90B8F0" style={{ width: '100%', color: colors.text, fontSize: 30, fontWeight: '700', textAlign: 'center', paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: '#ffffff55' }} />
      <Button title={t(current ? 'Save name' : 'Create playlist')} onPress={save} disabled={!name.trim()} />
    </View>
  </KeyboardAvoidingView></SafeAreaView></LinearGradient>;
}
