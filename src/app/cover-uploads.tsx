import { useState } from 'react';
import { Linking, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Button, Icon, IconButton, Message, useTheme } from '../components/ui';
import { useCoverUploads } from '../lib/cover-uploads';
import { useCreator } from '../lib/creator';

export default function CoverUploadsScreen() {
  const uploads = useCoverUploads(), creator = useCreator(), { colors, s } = useTheme();
  const [error, setError] = useState(''), [working, setWorking] = useState<string | null>(null);
  const run = async (id: string, action: () => Promise<void>) => { if (working) return; setWorking(id); setError(''); try { await action(); } catch (e) { setError(e instanceof Error ? e.message : 'Please try again.'); } finally { setWorking(null); } };
  const jobs = uploads.jobs.filter(j => j.username === creator.account?.username && j.status !== 'cancelled');
  return <SafeAreaView style={s.screen}><ScrollView contentContainerStyle={[s.content, { gap: 22, paddingBottom: 60 }]}>
    <View style={[s.navigationRow, { gap: 12 }]}><IconButton name="chevron-back" label="Back to creator studio" onPress={() => router.canGoBack() ? router.back() : router.replace('/creator-studio')} /><Text style={[s.heading, { fontSize: 26 }]}>Your uploads</Text></View>
    <Button title="Upload cover" icon="add" disabled={!!uploads.activeId || !creator.account} onPress={() => router.push('/upload-cover')} />
    {uploads.notifications === false && <><Message>Notifications are off. Your finished covers will appear here.</Message><Button title="Notification settings" secondary onPress={() => void Linking.openSettings()} /></>}
    {uploads.notifications === null && <Text style={s.body}>Come back here to share your cover when processing finishes.</Text>}
    {!!(error || uploads.error) && <Message error>{error || uploads.error}</Message>}
    {!jobs.length && <Text style={s.body}>{uploads.loading ? 'Loading your uploads…' : 'Your uploads will appear here.'}</Text>}
    {jobs.map(job => {
      const active = uploads.activeId === job.id;
      return <View key={job.id} style={{ borderRadius: 22, padding: 20, gap: 14, backgroundColor: colors.card }}>
        <View style={[s.row, { gap: 12 }]}><Icon name={job.status === 'published' ? 'checkmark-circle' : job.status === 'failed' ? 'alert-circle-outline' : 'cloud-upload-outline'} color={colors.accent} /><View style={{ flex: 1, gap: 4 }}><Text style={{ color: colors.text, fontSize: 20, fontWeight: '700' }}>{job.title}</Text><Text style={s.body}>Originally by {job.original_artist}</Text></View></View>
        <Text accessibilityLiveRegion="polite" style={s.body}>{job.status === 'published' ? 'Your cover is live on Coverlane.' : job.status === 'processing' ? 'Processing your cover. You can leave the app.' : job.status === 'queued' ? job.error || 'Upload complete. Your cover is queued for processing.' : job.status === 'failed' ? job.error || 'Processing could not finish.' : active ? `Uploading… ${Math.round(uploads.progress*100)}%` : 'Upload paused. Resume to finish sending your files.'}</Text>
        {active && <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(uploads.progress*100) }} style={{ height: 6, borderRadius: 3, backgroundColor: colors.elevated, overflow: 'hidden' }}><View style={{ height: 6, backgroundColor: colors.accent, width: `${uploads.progress*100}%` }} /></View>}
        {job.status === 'published' && <Button title="Share to Instagram Story" icon="logo-instagram" onPress={() => uploads.share(job)} />}
        {job.status === 'uploading' && !active && uploads.localIds.includes(job.id) && <Button title="Resume upload" disabled={!!uploads.activeId || !!working} onPress={() => void run(job.id, () => uploads.resume(job.id))} />}
        {job.status === 'failed' && <Button title="Retry processing" disabled={!!working} onPress={() => void run(job.id, () => uploads.retry(job.id))} />}
        {['uploading','queued','failed'].includes(job.status) && !active && <Button title="Cancel upload" secondary disabled={!!uploads.activeId || !!working} onPress={() => void run(job.id, () => uploads.cancel(job.id))} />}
      </View>;
    })}
    <Button title="Refresh status" secondary disabled={uploads.loading} onPress={() => void uploads.refresh()} />
  </ScrollView></SafeAreaView>;
}
