import { LinearGradient } from 'expo-linear-gradient';
import { Icon } from './ui';
export function LikedArtwork({ size = 64 }: { size?: number }) {
  return <LinearGradient testID="liked-songs-artwork" colors={['#90B8F0', '#476d9e', '#203854']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: size, height: size, borderRadius: 4, alignItems: 'center', justifyContent: 'center' }}><Icon name="heart" color="#fff" size={size * 0.45} /></LinearGradient>;
}
