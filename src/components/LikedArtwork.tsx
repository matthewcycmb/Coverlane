import { LinearGradient } from 'expo-linear-gradient';
import { Icon, useTheme } from './ui';
export function LikedArtwork({ size = 64 }: { size?: number }) {
  const { colors } = useTheme();
  return <LinearGradient testID="liked-songs-artwork" colors={[colors.player, colors.card]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: size, height: size, borderRadius: 4, alignItems: 'center', justifyContent: 'center' }}><Icon name="heart" color={colors.accent} size={size * 0.45} /></LinearGradient>;
}
