import type { Playlist } from './types';

export function creatorSource(artist: Pick<Playlist, 'username' | 'source'>) {
  return artist.source === 'tiktok'
    ? { name: 'TikTok', followers: 'TikTok followers', icon: 'logo-tiktok' as const, url: `https://www.tiktok.com/@${artist.username}` }
    : { name: 'Instagram', followers: 'IG followers', icon: 'logo-instagram' as const, url: `https://www.instagram.com/${artist.username}/` };
}
