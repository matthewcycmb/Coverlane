import { useMemo, useRef, useState, type ComponentRef } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useI18n } from '../lib/i18n';

const genders = ['Woman', 'Man', 'Non-binary', 'Prefer not to say'];
function Wheel({ values, index, onChange, label, flex = 1 }: { values: string[]; index: number; onChange: (i: number) => void; label: string; flex?: number }) {
  const ref = useRef<ComponentRef<typeof ScrollView>>(null);
  return <ScrollView ref={ref} accessibilityLabel={label} showsVerticalScrollIndicator={false} snapToInterval={38} decelerationRate="fast" style={{ flex, height: 190 }} contentContainerStyle={{ paddingVertical: 76 }} onLayout={() => ref.current?.scrollTo({ y: index * 38, animated: false })} onMomentumScrollEnd={e => onChange(Math.max(0, Math.min(values.length - 1, Math.round(e.nativeEvent.contentOffset.y / 38))))}>
    {values.map((v, i) => <Pressable key={v} accessibilityRole="radio" accessibilityState={{ checked: index === i }} accessibilityLabel={v} onPress={() => { onChange(i); ref.current?.scrollTo({ y: i * 38, animated: true }); }} style={{ height: 38, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: index === i ? '#fff' : '#999', fontSize: 19 }}>{v}</Text></Pressable>)}
  </ScrollView>;
}
export function OnboardingPicker({ kind, value, onClose, onSave }: { kind: 'birthday' | 'gender'; value: string; onClose: () => void; onSave: (v: string) => void }) {
  const { t, language, locale } = useI18n();
  const insets = useSafeAreaInsets();
  const months = useMemo(() => {
    // Month names are calendar labels, not instants in the device's time zone.
    const formatter = new Intl.DateTimeFormat(locale, { month: 'long', timeZone: 'UTC' });
    return Array.from({ length: 12 }, (_, month) => formatter.format(new Date(Date.UTC(2000, month, 1))));
  }, [locale]);
  const initial = value && kind === 'birthday' ? new Date(`${value}T12:00:00`) : new Date(2000, 11, 1);
  const [month, setMonth] = useState(initial.getMonth()), [day, setDay] = useState(initial.getDate() - 1), [year, setYear] = useState(initial.getFullYear());
  const [gender, setGender] = useState(Math.max(0, genders.indexOf(value)));
  const count = new Date(year, month + 1, 0).getDate();
  const years = Array.from({ length: new Date().getFullYear() - 1899 }, (_, i) => String(1900 + i));
  const monthWheel = <Wheel label={t('Month')} flex={language === 'ko' ? 1 : 1.6} values={months} index={month} onChange={setMonth} />;
  const dayWheel = <Wheel label={t('Day')} values={Array.from({ length: count }, (_, i) => String(i + 1))} index={Math.min(day, count - 1)} onChange={setDay} />;
  const yearWheel = <Wheel label={t('Year')} values={years} index={year - 1900} onChange={i => setYear(i + 1900)} />;
  return <Modal transparent animationType="fade" onRequestClose={onClose}><View style={styles.overlay}><Pressable accessibilityLabel={t('Cancel selection')} onPress={onClose} style={StyleSheet.absoluteFill} /><View accessibilityViewIsModal style={[styles.sheet, { paddingBottom: insets.bottom + 20 }]}>
    <View style={styles.toolbar}><Pressable onPress={onClose} accessibilityRole="button"><Text style={styles.action}>{t('Cancel')}</Text></Pressable><Text style={styles.title}>{t(kind === 'birthday' ? 'Date of birth' : 'Gender')}</Text><Pressable accessibilityRole="button" onPress={() => onSave(kind === 'gender' ? genders[gender] : `${year}-${String(month + 1).padStart(2, '0')}-${String(Math.min(day + 1, count)).padStart(2, '0')}`)}><Text style={styles.action}>{t('Done')}</Text></Pressable></View>
    <View style={{ flexDirection: 'row', position: 'relative' }}><View pointerEvents="none" style={styles.selection} />{kind === 'gender' ? <Wheel label={t('Gender')} values={genders.map(value => t(value))} index={gender} onChange={setGender} /> : language === 'ko' ? <>{yearWheel}{monthWheel}{dayWheel}</> : <>{monthWheel}{dayWheel}{yearWheel}</>}</View>
  </View></View></Modal>;
}
const styles = StyleSheet.create({ overlay: { flex: 1, backgroundColor: '#0008', justifyContent: 'flex-end' }, sheet: { backgroundColor: '#242424', borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 16 }, toolbar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', height: 40, marginBottom: 10 }, action: { color: '#90B8F0', fontSize: 16, padding: 8 }, title: { color: '#fff', fontSize: 16, fontWeight: '600' }, selection: { position: 'absolute', top: 76, left: 0, right: 0, height: 38, backgroundColor: '#ffffff14', borderRadius: 8 } });
