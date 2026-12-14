import { useI18n } from '../lib/i18n';
import { View } from 'react-native';
import { useTheme } from './ui';

export function LoadingPlaceholder({ kind = 'rows', height = 460, coverSize = 210 }: { kind?: 'home' | 'playlist' | 'rows' | 'shelf' | 'artists'; height?: number; coverSize?: number }) {
  const { t } = useI18n();
  const { colors } = useTheme();
  const block = { backgroundColor: colors.card, borderRadius: 4 };
  return <View accessibilityRole="progressbar" accessibilityLabel={t("Loading music")} testID="music-placeholder" style={{ gap: 18, paddingTop: kind === 'rows' || kind === 'playlist' ? 12 : 0, overflow: 'hidden' }}>
    {kind === 'home' ? <View style={{ ...block, height, borderRadius: 24, padding: 16, justifyContent: 'space-between', alignItems: 'center' }}>
      <View style={{ backgroundColor: colors.elevated, height: 12, width: '55%', alignSelf: 'flex-start', borderRadius: 3 }} />
      <View style={{ backgroundColor: colors.elevated, width: coverSize, height: coverSize, borderRadius: 8 }} />
      <View style={{ width: '100%', gap: 12 }}><View style={{ backgroundColor: colors.elevated, height: 22, width: '75%', borderRadius: 3 }} /><View style={{ backgroundColor: colors.elevated, height: 14, width: '45%', borderRadius: 3 }} /></View>
      <View style={{ backgroundColor: colors.elevated, height: 4, width: '100%' }} /><View style={{ backgroundColor: colors.elevated, height: 56, width: 56, borderRadius: 28 }} />
    </View> : kind === 'shelf' || kind === 'artists' ? <View style={{ flexDirection: 'row', gap: 16 }}>{[0, 1, 2].map(i => <View key={i} style={{ width: coverSize, flexShrink: 0, gap: 10, alignItems: kind === 'artists' ? 'center' : 'flex-start' }}><View style={{ ...block, width: coverSize, height: coverSize, borderRadius: kind === 'artists' ? coverSize / 2 : 4 }} /><View style={{ ...block, width: '82%', height: 12 }} />{kind === 'shelf' && <View style={{ ...block, width: '60%', height: 12 }} />}</View>)}</View> : <>
      {kind === 'playlist' && <View style={{ ...block, width: 210, height: 210, alignSelf: 'center', marginBottom: 20 }} />}
      {[0, 1, 2, 3, 4].map(i => <View key={i} style={{ flexDirection: 'row', gap: 12, alignItems: 'center', height: 64 }}><View style={{ ...block, width: 64, height: 64 }} /><View style={{ flex: 1, gap: 10 }}><View style={{ ...block, height: 17, width: i % 2 ? '65%' : '82%' }} /><View style={{ ...block, height: 12, width: '42%' }} /></View></View>)}
    </>}
  </View>;
}
