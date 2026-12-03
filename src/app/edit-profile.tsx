import { useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { File, Paths } from 'expo-file-system';
import { Button, Icon, IconButton, Message, useTheme } from '../components/ui';
import { useCreator } from '../lib/creator';
import { useLibrary } from '../lib/library';
import { request, mediaUrl } from '../lib/api';
import { usePreferences } from '../lib/preferences';

export default function EditProfile() {
  const { colors, s } = useTheme();
  const { preferences, updateProfile } = usePreferences();
  const creator = useCreator(); const { refresh } = useLibrary(); const owned = creator.account?.profile;
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState(owned?.name || preferences.name); const [bio, setBio] = useState(owned ? owned.biography || '' : preferences.bio);
  const [avatar, setAvatar] = useState(owned ? owned.avatar : preferences.avatar); const [banner, setBanner] = useState(owned ? owned.banner || null : preferences.banner);
  const [playlistName, setPlaylistName] = useState(owned?.playlistName || owned?.name || '');
  const [error, setError] = useState(''); const [picking, setPicking] = useState(false);
  const pick = async (kind: 'avatar' | 'banner') => {
    if (picking) return;
    setPicking(true); setError('');
    try {
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: kind === 'avatar', aspect: kind === 'avatar' ? [1, 1] : [2, 1], quality: 0.8, base64: !!owned || Platform.OS === 'web' });
      if (result.canceled) return;
      const asset = result.assets[0]; let uri = asset.uri;
      if (owned) uri = (await request<{ file: string }>('/api/creator/photo', { base64: asset.base64 })).file;
      else if (Platform.OS === 'web') uri = `data:${asset.mimeType || 'image/jpeg'};base64,${asset.base64}`;
      else {
        const ext = asset.uri.split('.').pop()?.replace(/[^a-zA-Z0-9]/g, '') || 'jpg';
        const saved = new File(Paths.document, `profile-${kind}-${Date.now()}.${ext}`);
        new File(asset.uri).copy(saved); uri = saved.uri;
      }
      if (kind === 'avatar') setAvatar(uri); else setBanner(uri);
    } catch { setError('Could not open that photo. Please choose another image.'); }
    finally { setPicking(false); }
  };
  const photo = (uri: string) => owned ? mediaUrl(uri) : uri;
  const save = async () => {
    if (saving) return; setSaving(true); setError('');
    try {
      if (owned) { await creator.updateProfile({ name, biography: bio, avatar, banner, playlistName }); await refresh(); }
      else await updateProfile({ name, bio, avatar, banner });
      router.back();
    } catch (e) { setError((e as Error).message); }
    finally { setSaving(false); }
  };
  return <SafeAreaView style={s.screen}><KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <View style={[s.row, s.content, { justifyContent: 'space-between', minHeight: 56 }]}><IconButton name="close" label="Cancel profile edits" onPress={() => router.back()} /><Text style={{ color: colors.text, fontSize: 18, fontWeight: '700' }}>Edit profile</Text><View style={{ width: 44 }} /></View>
    <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={[s.content, { gap: 20, paddingBottom: 40 }]}>
      <Pressable accessibilityRole="button" accessibilityLabel="Choose banner photo" disabled={picking} onPress={() => void pick('banner')} style={{ height: 160, backgroundColor: '#324d74', borderRadius: 16, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>{banner && <Image source={{ uri: photo(banner) }} style={{ position: 'absolute', width: '100%', height: '100%' }} />}<View style={{ padding: 12, borderRadius: 24, backgroundColor: '#0007' }}><Icon name="camera-outline" /></View><Text style={{ color: colors.text, marginTop: 6 }}>Change banner</Text></Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="Choose profile photo" disabled={picking} onPress={() => void pick('avatar')} style={{ alignSelf: 'center', alignItems: 'center', gap: 8 }}><View style={{ width: 90, height: 90, borderRadius: 45, backgroundColor: colors.accent, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>{avatar ? <Image source={{ uri: photo(avatar) }} style={{ width: 90, height: 90 }} /> : <Icon name="camera-outline" color="#142033" size={30} />}</View><Text style={{ color: colors.accent }}>Change photo</Text></Pressable>
      {error ? <Message error>{error}</Message> : null}
      <View style={{ gap: 8 }}><Text style={s.body}>Name</Text><TextInput accessibilityLabel="Profile name" value={name} onChangeText={setName} maxLength={60} style={s.input} selectionColor={colors.accent} /></View>
      {owned && <View style={{ gap: 8 }}><Text style={s.body}>Main playlist name</Text><TextInput accessibilityLabel="Main playlist name" value={playlistName} onChangeText={setPlaylistName} maxLength={100} style={s.input} /></View>}
      <View style={{ gap: 8 }}><Text style={s.body}>Bio</Text><TextInput accessibilityLabel="Profile bio" value={bio} onChangeText={setBio} maxLength={300} multiline style={[s.input, { minHeight: 112, paddingTop: 16, textAlignVertical: 'top' }]} selectionColor={colors.accent} /><Text style={[s.body, { textAlign: 'right', fontSize: 12 }]}>{bio.length}/300</Text></View>
      <Button title="Save profile" disabled={!name.trim() || picking || saving} onPress={() => void save()} />
    </ScrollView>
  </KeyboardAvoidingView></SafeAreaView>;
}
