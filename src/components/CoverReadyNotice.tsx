import { Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { usePathname } from 'expo-router';
import { useCoverUploads } from '../lib/cover-uploads';
import { Button, IconButton, useTheme } from './ui';

export function CoverReadyNotice() {
  const uploads = useCoverUploads(), { colors, s } = useTheme(), insets = useSafeAreaInsets(), path = usePathname();
  const job = uploads.jobs.find(j => j.status === 'published' && !j.seen_at);
  if (!job || ['/cover-uploads','share-song','/upload-cover'].includes(path) || path.startsWith('/share-')) return null;
  return <View accessibilityLiveRegion="polite" style={{ position: 'absolute', top: insets.top+8, left: 16, right: 16, borderRadius: 24, padding: 18, gap: 12, backgroundColor: colors.elevated, borderColor: colors.line, borderWidth: 1 }}>
    <View style={[s.row, { gap: 8 }]}><View style={{ flex: 1, gap: 4 }}><Text style={{ color: colors.text, fontWeight: '700', fontSize: 18 }}>Your cover is ready 🎶</Text><Text style={s.body} numberOfLines={2}>{job.title} is live on Coverlane.</Text></View><IconButton name="close" label="Dismiss cover notification" onPress={() => void uploads.seen(job.id).catch(() => {})} /></View>
    <Button title="Share to Instagram Story" icon="logo-instagram" onPress={() => uploads.share(job)} />
  </View>;
}
