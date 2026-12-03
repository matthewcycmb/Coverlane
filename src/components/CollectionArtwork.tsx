import { StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Image } from 'expo-image';
import { Artwork, Icon } from './ui';
import { LikedArtwork } from './LikedArtwork';
import type { Collection } from '../lib/collections';
import { validCoverArt } from '../lib/playlist-cover';

export function CollectionArtwork({ collection, fallback, size }: { collection: Pick<Collection, 'system' | 'coverImage' | 'coverArt' | 'coverPath'>; fallback?: string | null; size: number }) {
  if (collection.system === 'liked') return <LikedArtwork size={size} />;
  if (validCoverArt(collection.coverArt)) return <LinearGradient testID="designed-playlist-cover" colors={[collection.coverArt.color, '#101824']} style={{ width: size, height: size, borderRadius: 4, overflow: 'hidden', justifyContent: 'center', alignItems: 'center' }}>
    <View style={{ opacity: 0.9, transform: [{ rotate: '-12deg' }], marginBottom: size * 0.12 }}><Icon name={collection.coverArt.symbol} color="#fff" size={size * 0.38} /></View>
    {!!collection.coverArt.title && <Text numberOfLines={2} style={{ position: 'absolute', left: size * 0.08, right: size * 0.08, bottom: size * 0.08, color: '#fff', fontWeight: '800', fontSize: Math.max(8, size * 0.095) }}>{collection.coverArt.title}</Text>}
  </LinearGradient>;
  if (collection.coverImage) return <Image testID="custom-playlist-photo" source={{ uri: collection.coverImage, cacheKey: collection.coverPath || collection.coverImage }} cachePolicy="memory-disk" contentFit="cover" style={{ width: size, height: size, borderRadius: 4 }} />;
  if (fallback) return <Artwork file={fallback} size={size} style={{ borderRadius: 4 }} />;
  return <View testID="automatic-playlist-cover" style={{ width: size, height: size, backgroundColor: '#333', borderRadius: 4, alignItems: 'center', justifyContent: 'center' }}><Icon name="musical-notes-outline" size={size * 0.28} color="#b3b3b3" /><View style={StyleSheet.absoluteFill} /></View>;
}
