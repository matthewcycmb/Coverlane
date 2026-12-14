import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { File } from 'expo-file-system';
import { Button, Icon, IconButton, Message, useTheme } from '../components/ui';
import { useCreator } from '../lib/creator';
import { useCoverUploads } from '../lib/cover-uploads';
import type { UploadFile } from '../lib/cover-upload-client';
import { useAuth } from '../lib/auth';
import { localStorage } from '../lib/storage';
import { preservePickedUpload, releasePickedUpload, expirePickedUploads } from '../lib/upload-picker-files';

async function selectedUpload(kind: 'video' | 'image', asset: ImagePicker.ImagePickerAsset): Promise<UploadFile> {
  if (kind === 'video' && asset.duration && asset.duration > 600000) throw new Error('Choose a video up to 10 minutes long.');
  const size = new File(asset.uri).size;
  if (!size || size > (kind === 'video' ? 50 : 10) * 1024 * 1024) throw new Error(kind === 'video' ? 'Choose a video under 50 MB.' : 'Choose a cover image under 10 MB.');
  const type = asset.mimeType || (kind === 'video' ? asset.uri.toLowerCase().endsWith('.mov') ? 'video/quicktime' : 'video/mp4' : 'image/jpeg');
  if (!(kind === 'video' ? ['video/mp4', 'video/quicktime', 'video/webm'] : ['image/jpeg', 'image/png', 'image/webp']).includes(type)) throw new Error(kind === 'video' ? 'Choose an MP4, MOV or WebM video.' : 'Choose a JPEG, PNG or WebP cover image.');
  return preservePickedUpload({ uri: asset.uri, size, type, name: asset.fileName || (kind === 'video' ? 'Your video' : 'Cover image') });
}

export default function UploadCoverScreen() {
  const { account } = useCreator(), uploads = useCoverUploads(), { colors, s } = useTheme();
  const [owner] = useState(account?.username);
  const { user } = useAuth();
  const userId = user?.id;
  const [video, setVideo] = useState<UploadFile | null>(null), [image, setImage] = useState<UploadFile | null>(null);
  const [title, setTitle] = useState(''), [artist, setArtist] = useState(''), [rights, setRights] = useState(false);
  const [picking, setPicking] = useState(false), [error, setError] = useState('');
  const accountChanged = !owner || owner !== account?.username;
  const busy = !!uploads.activeId || picking;
  const identity = useRef({ userId, owner: account?.username, alive: true });
  useLayoutEffect(() => {
    identity.current = { userId, owner: account?.username, alive: true };
    return () => { identity.current.alive = false; };
  }, [userId, account?.username]);
  const pickerKey = `coverlane.upload-picker.${userId}.${owner}`;
  useEffect(() => { void expirePickedUploads(); }, []);
  useEffect(() => {
    if (Platform.OS !== 'android' || !userId || !owner) return;
    let alive = true;
    const recoveryIdentity = identity.current;
    // Android may destroy MainActivity while the system picker is open. Save
    // only this account's draft and recover only the picker opened by this form.
    const recover = async () => {
      const draft = JSON.parse(localStorage.get(pickerKey) || 'null');
      if (!draft || draft.userId !== userId || draft.owner !== owner || !['video', 'image'].includes(draft.kind) || Date.now() - draft.at > 86400000) return;
      const result = await ImagePicker.getPendingResultAsync();
      if (!alive || !recoveryIdentity.alive || identity.current !== recoveryIdentity) return;
      setTitle(draft.title); setArtist(draft.artist); setRights(draft.rights); setVideo(draft.video); setImage(draft.image);
      if (result && 'code' in result) throw new Error(result.message || 'Could not open that file.');
      if (result && !result.canceled && result.assets?.[0]) {
        const selected = await selectedUpload(draft.kind, result.assets[0]);
        if (!alive || !recoveryIdentity.alive || identity.current !== recoveryIdentity) { void releasePickedUpload(selected); return; }
        if (draft.kind === 'video') setVideo(selected); else setImage(selected);
        void releasePickedUpload(draft.kind === 'video' ? draft.video : draft.image);
      }
      localStorage.set(pickerKey, 'null');
    };
    void recover().catch(e => { if (alive) setError(e instanceof Error ? e.message : 'Could not open that file.'); });
    return () => { alive = false; };
  }, [owner, pickerKey, userId]);
  const pick = async (kind: 'video'|'image') => {
    if (busy || accountChanged) return;
    const selectionIdentity = identity.current;
    setPicking(true); setError('');
    try {
      if (Platform.OS === 'web') throw new Error('Open Coverlane on your phone to upload a cover.');
      if (Platform.OS === 'android') localStorage.set(pickerKey, JSON.stringify({ userId, owner, kind, video, image, title, artist, rights, at: Date.now() }));
      const result = await ImagePicker.launchImageLibraryAsync(kind === 'video'
        ? { mediaTypes: ['videos'], allowsMultipleSelection: false, videoExportPreset: ImagePicker.VideoExportPreset.Passthrough }
        : { mediaTypes: ['images'], allowsEditing: true, aspect: [1,1], quality: 0.9 });
      if (Platform.OS === 'android') localStorage.set(pickerKey, 'null');
      if (result.canceled || !selectionIdentity.alive || identity.current !== selectionIdentity) return;
      const selected = await selectedUpload(kind, result.assets[0]);
      if (!selectionIdentity.alive || identity.current !== selectionIdentity) { void releasePickedUpload(selected); return; }
      if (kind === 'video') setVideo(selected); else setImage(selected);
      void releasePickedUpload(kind === 'video' ? video : image);
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not open that file.'); }
    finally { setPicking(false); }
  };
  return <SafeAreaView style={s.screen}><KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <View style={[s.navigationRow, s.content, { gap: 12 }]}><IconButton name="chevron-back" label="Back" onPress={() => router.back()} /><Text style={[s.heading, { fontSize: 26 }]}>Upload cover</Text></View>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[s.content, { gap: 24, paddingBottom: 48 }]}>
      {accountChanged ? <Message>Choose your creator account again before uploading.</Message> : <>
        <Text style={s.body}>Publish to {account?.profile.name || owner}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={video ? 'Change cover video' : 'Select cover video'} disabled={busy} onPress={() => void pick('video')} style={{ backgroundColor: colors.card, borderRadius: 24, padding: 28, alignItems: 'center', gap: 12, borderWidth: 1, borderColor: colors.line }}>
          <Icon name={video ? 'checkmark-circle-outline' : 'cloud-upload-outline'} size={40} color={colors.accent} />
          <Text style={{ color: colors.text, fontSize: 18, fontWeight: '600' }}>{video ? video.name : 'Choose your video'}</Text>
          <Text style={s.body}>{video ? `${(video.size/1024/1024).toFixed(1)} MB · Tap to change` : 'Up to 10 minutes · 50 MB'}</Text>
        </Pressable>
        <View style={{ gap: 10 }}><Text style={{ color: colors.text, fontWeight: '600' }}>Song title</Text><TextInput accessibilityLabel="Song title" placeholder="What song are you covering?" placeholderTextColor={colors.muted} style={s.input} value={title} onChangeText={setTitle} maxLength={200} editable={!busy} /></View>
        <View style={{ gap: 10 }}><Text style={{ color: colors.text, fontWeight: '600' }}>Original artist</Text><TextInput accessibilityLabel="Original artist" placeholder="Who originally performed it?" placeholderTextColor={colors.muted} style={s.input} value={artist} onChangeText={setArtist} maxLength={200} editable={!busy} /></View>
        <Pressable accessibilityRole="button" accessibilityLabel="Choose cover image" disabled={busy} onPress={() => void pick('image')} style={[s.row, { gap: 18 }]}>
          <View style={{ width: 100, height: 100, borderRadius: 16, backgroundColor: colors.card, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>{image ? <Image source={{ uri: image.uri }} style={{ width: 100, height: 100 }} /> : <Icon name="image-outline" size={32} />}</View>
          <View style={{ flex: 1, gap: 6 }}><Text style={{ color: colors.text, fontSize: 17, fontWeight: '600' }}>{image ? 'Change cover image' : 'Add cover image'}</Text><Text style={s.body}>Shown on your profile and Story</Text></View>
        </Pressable>
        <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: rights }} accessibilityLabel="I have permission to upload and distribute this cover" disabled={busy} onPress={() => setRights(!rights)} style={[s.row, { gap: 12, alignItems: 'flex-start', paddingVertical: 8 }]}><Icon name={rights ? 'checkbox' : 'square-outline'} color={rights ? colors.accent : colors.muted} /><Text style={[s.body, { flex: 1 }]}>I have permission to upload and distribute this recording and the music it contains.</Text></Pressable>
        <Text style={[s.body, { fontSize: 13 }]}>Keep Coverlane open until the upload finishes. Processing will continue if you leave afterwards.</Text>
        {!!(error || uploads.error) && <Message error>{error || uploads.error}</Message>}
        <Button title={busy ? 'Preparing upload…' : 'Publish cover'} icon="cloud-upload-outline" disabled={busy || !video || !image || !title.trim() || !artist.trim() || !rights} onPress={() => { if (video && image && owner) void uploads.start({ username: owner, title: title.trim(), originalArtist: artist.trim(), video, image }); }} />
      </>}
    </ScrollView>
  </KeyboardAvoidingView></SafeAreaView>;
}
