import { useI18n } from '../lib/i18n';
import { useEffect, type ComponentRef, type Ref } from 'react';
import { Animated, Easing, TextInput } from 'react-native';
import { GlassSurface } from './Glass';
import { Icon, IconButton, useTheme } from './ui';
import { useMotionValue } from '../lib/motion';
import { usePreferences } from '../lib/preferences';

// Always mounted. Revealing the field expands one measured slot, instead of
// inserting a new header during iOS's overscroll spring.
export function PlaylistSearch({ visible, value, onChange, inputRef, label = 'Find a track' }: { visible: boolean; value: string; onChange: (value: string) => void; inputRef?: Ref<ComponentRef<typeof TextInput>>; label?: string }) {
  const { t } = useI18n();
  const { colors, s } = useTheme(); const { reduceMotion } = usePreferences();
  const progress = useMotionValue(0);
  useEffect(() => {
    const animation = Animated.timing(progress, { toValue: visible ? 1 : 0, duration: reduceMotion ? 0 : 320, easing: Easing.out(Easing.cubic), useNativeDriver: false });
    animation.start(); return () => animation.stop();
  }, [visible, reduceMotion, progress]);
  return <Animated.View testID="playlist-search-reveal" pointerEvents={visible ? 'auto' : 'none'} aria-hidden={!visible} accessibilityElementsHidden={!visible} importantForAccessibility={visible ? 'auto' : 'no-hide-descendants'} style={{ height: progress.interpolate({ inputRange: [0, 1], outputRange: [0, 58] }), opacity: progress, overflow: 'hidden' }}>
    <GlassSurface interactive={false} style={[s.row, { borderRadius: 8, gap: 8, paddingHorizontal: 12, height: 42 }]}><Icon name="search-outline" size={20} /><TextInput ref={inputRef} accessibilityLabel={t(label)} value={value} onChangeText={onChange} autoFocus={false} autoCorrect={false} placeholder={t("Find on this page")} placeholderTextColor={colors.muted} style={{ height: 42, flex: 1, color: colors.text, fontSize: 15 }} />{!!value && <IconButton name="close" label={t("Clear playlist search")} glass={false} size={18} onPress={() => onChange('')} style={{ width: 30, height: 36 }} />}</GlassSurface>
  </Animated.View>;
}
