import { useRef, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { APP_ICONS, appIcon } from '../lib/app-icons';
import { useAppIcon } from '../lib/app-icon';
import { useTheme } from '../lib/theme';
import { Icon } from './ui';
import { useI18n } from '../lib/i18n';

export function AppIconPicker({ onBack, onContinue, buttonTitle = 'Start listening', busy = false, error = '' }: { onBack: () => void; onContinue: () => Promise<void>; buttonTitle?: string; busy?: boolean; error?: string }) {
  const { t, errorText } = useI18n();
  const { icon, setIcon, changing, supportsHomeIcon } = useAppIcon();
  const { colors } = useTheme();
  const [selected, select] = useState(icon.id), [saveError, setSaveError] = useState('');
  const saving = useRef(false);
  const choice = appIcon(selected), disabled = busy || changing;
  const save = async () => {
    if (disabled || saving.current) return;
    saving.current = true;
    setSaveError('');
    try { await setIcon(selected); await onContinue(); }
    catch { setSaveError('Your icon could not be saved. Please try again.'); }
    finally { saving.current = false; }
  };
  return <SafeAreaView testID="app-icon-screen" style={{ flex: 1, backgroundColor: colors.bg }}><ScrollView bounces={false} contentContainerStyle={s.page}>
    <Pressable accessibilityRole="button" accessibilityLabel={t('Back')} disabled={disabled} onPress={onBack} hitSlop={8} style={s.back}><Icon name="chevron-back" size={23} color={colors.text} /></Pressable>
    <Text accessibilityRole="header" style={[s.title, { color: colors.text }]}>{t('Make it yours')}</Text>
    <Text style={[s.subtitle, { color: colors.muted }]}>{t(supportsHomeIcon ? 'Pick a color for your app icon and Coverlane logo.' : 'Pick a color for your Coverlane logo.')}</Text>
    <View style={[s.preview, { backgroundColor: colors.stage }]}>
      <View style={s.iconShadow}><Image testID="app-icon-preview" accessibilityLabel={t('{color} Coverlane icon', { color: t(choice.name) })} source={choice.image} style={s.hero} /></View>
      <Text style={{ color: colors.text, fontSize: 17, fontWeight: '600' }}>Coverlane</Text>
      <Text testID="app-icon-name" accessibilityLiveRegion="polite" style={{ color: colors.muted, fontSize: 13 }}>{t(choice.name)}</Text>
    </View>
    <View accessibilityRole="radiogroup" accessibilityLabel={t('Logo color')} style={s.grid}>{APP_ICONS.map(option => <Pressable key={option.id} testID={`app-icon-${option.id}`} accessibilityRole="radio" accessibilityLabel={t('{color} icon', { color: t(option.name) })} accessibilityState={{ checked: selected === option.id, disabled }} aria-checked={selected === option.id} disabled={disabled} onPress={() => select(option.id)} style={s.option}>
      <View style={[s.choice, { borderColor: selected === option.id ? colors.text : 'transparent' }]}><Image source={option.image} style={s.thumbnail} /></View>
      <Text style={{ color: selected === option.id ? colors.text : colors.muted, fontSize: 12, fontWeight: selected === option.id ? '700' : '400' }}>{t(option.name)}</Text>
    </Pressable>)}</View>
    {!!(saveError || error) && <Text accessibilityRole="alert" style={{ color: colors.danger, fontSize: 14, lineHeight: 20 }}>{errorText(saveError || error)}</Text>}
    <Pressable testID="app-icon-continue" accessibilityRole="button" accessibilityLabel={t(buttonTitle)} accessibilityState={{ disabled, busy: disabled }} disabled={disabled} onPress={() => void save()} style={({ pressed }) => [s.continue, { backgroundColor: colors.accent, opacity: disabled ? .5 : pressed ? .75 : 1 }]}><Text style={{ color: colors.onAccent, fontSize: 16, fontWeight: '700' }}>{t(disabled ? 'Saving…' : buttonTitle)}</Text></Pressable>
  </ScrollView></SafeAreaView>;
}
const s = StyleSheet.create({
  page: { flexGrow: 1, paddingHorizontal: 24, paddingTop: 12, paddingBottom: 16, width: '100%', maxWidth: 540, alignSelf: 'center', gap: 12 },
  back: { width: 44, height: 44, marginLeft: -8, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 30, lineHeight: 35, fontWeight: '800', letterSpacing: -.9, marginTop: 12 }, subtitle: { fontSize: 13, lineHeight: 20 },
  preview: { flex: 1, minHeight: 220, maxHeight: 300, marginTop: 12, borderRadius: 24, justifyContent: 'center', alignItems: 'center', gap: 10, padding: 20 },
  iconShadow: { borderRadius: 25, shadowColor: '#000', shadowOpacity: .16, shadowRadius: 18, shadowOffset: { width: 0, height: 9 } }, hero: { width: 112, height: 112, borderRadius: 25 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', rowGap: 10, paddingVertical: 10 }, option: { width: '30%', alignItems: 'center', gap: 5, minHeight: 90 },
  choice: { padding: 4, borderWidth: 2, borderRadius: 20 }, thumbnail: { width: 54, height: 54, borderRadius: 13 },
  continue: { minHeight: 52, borderRadius: 28, alignItems: 'center', justifyContent: 'center', padding: 12, marginTop: 4 },
});
