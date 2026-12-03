import { StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Artwork } from './ui';

export function MixArtwork({ file, title, size }: { file?: string | null; title: string; size: number }) {
  return <View testID="mix-artwork" style={{ width: size, height: size, overflow: 'hidden', backgroundColor: '#202020' }}>
    <Artwork file={file} size={size} style={{ borderRadius: 0 }} />
    <LinearGradient colors={['#00000000', '#00000000', '#000000b3']} locations={[0, 0.35, 1]} style={StyleSheet.absoluteFill} />
    <Text numberOfLines={2} style={{ position: 'absolute', bottom: 13, left: 10, right: 10, color: '#fff', fontSize: 16, lineHeight: 20, fontWeight: '700', letterSpacing: -0.3 }}>{title}</Text>
    <View testID="mix-accent-edge" style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: 4, backgroundColor: '#90B8F0' }} />
  </View>;
}
