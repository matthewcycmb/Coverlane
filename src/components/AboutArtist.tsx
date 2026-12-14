import { useI18n } from '../lib/i18n';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { Button, useTheme, useThemeStyles, type ThemeColors } from './ui';
import { useCollections } from '../lib/collections';
import { RemoteImage } from './RemoteImage';
import type { Playlist } from '../lib/types';

export function FollowButton({ artist }: { artist: Playlist }) {
  const { t } = useI18n();
  const { colors } = useTheme();
  const { follows, toggleFollow } = useCollections();
  const following = follows.includes(artist.username);
  return <Button title={following ? t("Following") : t("Follow")} secondary onPress={() => toggleFollow(artist.username)} style={{ minHeight: 36, paddingHorizontal: 18, borderWidth: 1, borderColor: following ? colors.accent : colors.line }} />;
}
export function AboutArtist({ artist, onOpen }: { artist: Playlist; onOpen?: () => void }) {
  const { t, locale } = useI18n();
  const { s, colors } = useTheme();
  const styles = useThemeStyles(makeStyles);
  return <View style={styles.card}>
    <Pressable accessibilityRole="button" accessibilityLabel={t("About {name}", { name: artist.name })} onPress={onOpen || (() => router.push(`/artist/${artist.username}`))} style={styles.image}>
      {!!(artist.avatar || artist.tracks[0]?.artwork) && <RemoteImage file={(artist.avatar || artist.tracks[0]?.artwork)!} style={StyleSheet.absoluteFill} />}
      <LinearGradient colors={['#0008', 'transparent', '#0005']} style={StyleSheet.absoluteFill} />
      <Text style={{ color: '#fff', fontSize: 20, fontWeight: '700' }}>{t("About the artist")}</Text>
    </Pressable>
    <View style={{ padding: 18, gap: 18 }}><View style={[s.row, { gap: 12 }]}><View style={{ flex: 1, gap: 7 }}><Text style={{ color: colors.text, fontSize: 22, fontWeight: '700' }}>{artist.name}</Text><Text style={s.body}>{artist.monthlyListeners == null ? t("Monthly listeners unavailable") : t("{count} monthly listeners", { count: artist.monthlyListeners.toLocaleString(locale) })}</Text></View><FollowButton artist={artist} /></View><Text style={s.body} numberOfLines={4}>{artist.biography || t("Listen to the latest music from @{username}.", { username: artist.username })}</Text></View>
  </View>;
}
const makeStyles = (colors: ThemeColors) => StyleSheet.create({ card: { borderRadius: 22, overflow: 'hidden', backgroundColor: colors.card, marginTop: 16 }, image: { height: 220, padding: 18, backgroundColor: '#333' } });
