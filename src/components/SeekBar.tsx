import { useI18n } from '../lib/i18n';
import { useState } from 'react';
import { Text, View } from 'react-native';
import Slider from '@react-native-community/slider';
import { clockTime } from '../lib/api';
import { useTheme } from './ui';

export function SeekBar({ current, duration, onSeek, label = 'Track position', color = '#fff', mutedColor = '#ffffffb8', trackColor = '#ffffff40' }: { current: number; duration: number; onSeek: (seconds: number) => void; label?: string; color?: string; mutedColor?: string; trackColor?: string }) {
  const { t } = useI18n();
  const { s } = useTheme();
  const [seeking, setSeeking] = useState<number | null>(null);
  const time = seeking ?? current;
  const text = { color: mutedColor, fontSize: 11, lineHeight: 14, fontVariant: ['tabular-nums'] as ('tabular-nums')[] };
  return <View style={{ height: 42, flexShrink: 0 }}>
    {/* Let UISlider draw both rails. Supplying translucent track images as well
        as tint colors can leave the remaining rail invisible on iOS. */}
    <Slider accessibilityLabel={t(label)} minimumValue={0} maximumValue={Math.max(1, duration)} value={Math.min(duration, Math.max(0, time))} minimumTrackTintColor={color} maximumTrackTintColor={trackColor} thumbTintColor={color} thumbSize={12} onSlidingStart={setSeeking} onValueChange={value => { if (seeking !== null) setSeeking(value); }} onSlidingComplete={value => { onSeek(value); setSeeking(null); }} style={{ height: 36, marginTop: -6, marginBottom: -2, marginHorizontal: -2 }} />
    <View style={[s.row, { justifyContent: 'space-between' }]}><Text testID={label === 'Track position' ? 'elapsed-time' : 'discovery-elapsed-time'} style={text}>{clockTime(time)}</Text><Text style={text}>-{clockTime(Math.max(0, duration - time))}</Text></View>
  </View>;
}
