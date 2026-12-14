import { Pressable, StyleSheet, Text, View, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { LinearGradient } from 'expo-linear-gradient';
import { type ComponentProps, type ReactNode } from 'react';
import { useI18n } from '../lib/i18n';
import { RemoteImage } from './RemoteImage';
import type { Playlist } from '../lib/types';
import type { ArtworkPriority } from '../lib/artwork-queue';
import { GlassSurface, nativeGlassAvailable } from './Glass';

import { useTheme } from '../lib/theme';
export { useTheme, useThemeStyles } from '../lib/theme';
export type { ThemeColors } from '../lib/theme';

export type IconName = ComponentProps<typeof Ionicons>['name'];

export function Icon({ name, size = 22, color }: { name: IconName; size?: number; color?: string }) {
  const { colors } = useTheme();
  return <Ionicons name={name} size={size} color={color ?? colors.text} />;
}

export function IconButton({ name, label, onPress, size = 22, color, style, disabled = false, tint, glass = true, hitSlop = 8 }: { name: IconName; label: string; onPress: () => void; size?: number; color?: string; style?: StyleProp<ViewStyle>; disabled?: boolean; tint?: string; glass?: boolean; hitSlop?: PressableProps['hitSlop'] }) {
  const { s } = useTheme();
  // Allow thumb taps around the circle; onPress still lets scrolling cancel a tap.
  return <Pressable pointerEvents="box-only" hitSlop={hitSlop} accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress} style={({ pressed }) => [s.iconButton, style, { opacity: disabled ? 0.3 : pressed && !nativeGlassAvailable ? 0.7 : 1 }]}>{glass ? <GlassSurface tint={tint} style={[StyleSheet.absoluteFill, { borderRadius: 30, alignItems: 'center', justifyContent: 'center' }]}><Icon name={name} size={size} color={color} /></GlassSurface> : <Icon name={name} size={size} color={color} />}</Pressable>;
}

export function Button({ title, onPress, icon, secondary = false, disabled = false, style }: { title: string; onPress: () => void; icon?: IconName; secondary?: boolean; disabled?: boolean; style?: StyleProp<ViewStyle> }) {
  const { colors, s } = useTheme();
  const layout = StyleSheet.flatten(style);
  return <Pressable pointerEvents="box-only" accessibilityRole="button" accessibilityLabel={title} disabled={disabled} onPress={onPress} style={({ pressed }) => [{ borderRadius: 28, flex: layout?.flex, width: layout?.width }, { opacity: disabled ? 0.4 : pressed && !nativeGlassAvailable ? 0.8 : 1 }]}>
    <GlassSurface tint={secondary ? undefined : colors.accent} style={[s.button, style, { flex: undefined }]}>
    {icon && <Icon name={icon} size={20} color={secondary ? colors.text : colors.onAccent} />}<Text style={[s.buttonText, secondary && { color: colors.text }]}>{title}</Text>
    </GlassSurface>
  </Pressable>;
}

export function Artwork({ file, size = 52, style, priority = 'normal', enabled = true }: { file?: string | null; size?: number; style?: StyleProp<ViewStyle>; priority?: ArtworkPriority; enabled?: boolean }) {
  const { colors, s } = useTheme();
  return <View style={[s.artwork, { width: size, height: size, backgroundColor: file ? colors.card : colors.elevated }, style]}>{file ? <RemoteImage file={file} priority={priority} enabled={enabled} style={StyleSheet.absoluteFill} /> : <Icon name="musical-notes" color={colors.accent} size={size / 3} />}</View>;
}

export function Cover({ playlist, size = 200 }: { playlist: Playlist; size?: number }) {
  const { colors, s } = useTheme();
  const art = playlist.tracks.filter(track => track.artwork).slice(0, 4);
  return <View style={[s.cover, { width: size, height: size }]}>
    {art.length >= 4 ? art.map(track => <RemoteImage key={track.id} file={track.artwork!} style={{ width: '50%', height: '50%' }} />) : <Artwork file={art[0]?.artwork || playlist.avatar} size={size} />}
    <LinearGradient colors={['transparent', '#00000040']} style={StyleSheet.absoluteFill} />
    <View style={s.coverBadge}><Icon name="musical-notes" size={14} color={colors.onAccent} /></View>
  </View>;
}

export function Message({ children, error = false }: { children: ReactNode; error?: boolean }) {
  const { colors, s } = useTheme();
  const { errorText } = useI18n();
  return <View style={[s.message, error && { borderWidth: 1, borderColor: colors.danger }]}><Icon name={error ? 'alert-circle-outline' : 'information-circle-outline'} size={20} color={error ? colors.danger : colors.accent} /><Text style={[s.messageText, error && { color: colors.danger }]}>{error && typeof children === 'string' ? errorText(children) : children}</Text></View>;
}
