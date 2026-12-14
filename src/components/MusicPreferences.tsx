import { Pressable, Text, View } from 'react-native';
import { MUSIC_LANGUAGES, MUSIC_SCENES } from '../../supabase/functions/_shared/music-profile';
import { useTaste } from '../lib/taste';
import { useTheme } from './ui';
import { useI18n } from '../lib/i18n';

export function MusicPreferences() {
  const { t } = useI18n();
  const { taste, configure } = useTaste(), { colors } = useTheme();
  const toggle = (field: 'languages' | 'scenes', id: string) => configure({ [field]: taste[field].includes(id) ? taste[field].filter(v => v !== id) : [...taste[field], id] });
  return <View style={{ gap: 20 }}><Text style={{ color: colors.muted, fontSize: 15, lineHeight: 22 }}>{t('Choose any you enjoy, or leave these open to discover music in every language. You can change this in Settings.')}</Text>
    {([['languages', 'Song languages', MUSIC_LANGUAGES], ['scenes', 'Music scenes', MUSIC_SCENES]] as const).map(([field, title, choices]) => <View key={field} style={{ gap: 12 }}><Text style={{ color: colors.text, fontSize: 20, fontWeight: '700' }}>{t(title)}</Text><View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>{choices.map(([id, label]) => {
      const selected = taste[field].includes(id);
      return <Pressable key={id} accessibilityRole="checkbox" accessibilityLabel={t(label)} accessibilityState={{ checked: selected }} onPress={() => toggle(field, id)} style={({ pressed }) => ({ paddingVertical: 12, paddingHorizontal: 18, borderRadius: 24, backgroundColor: selected ? colors.accent : colors.card, borderColor: selected ? colors.accent : colors.line, borderWidth: 1, opacity: pressed ? 0.75 : 1 })}><Text style={{ color: selected ? colors.onAccent : colors.text, fontSize: 15, fontWeight: '600' }}>{t(label)}</Text></Pressable>;
    })}</View></View>)}
  </View>;
}
