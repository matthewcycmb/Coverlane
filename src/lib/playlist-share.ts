import type { Collection } from './collections';
import type { CoverArt } from './playlist-cover';
import type { Playlist } from './types';

export type PlaylistStoryLayout = 'tracks' | 'cover';
export type PlaylistStoryTone = 'colour' | 'gradient' | 'dark';
export const PLAYLIST_STORY_LAYOUTS: PlaylistStoryLayout[] = ['tracks', 'cover'];
export const PLAYLIST_STORY_TONES: PlaylistStoryTone[] = ['colour', 'gradient', 'dark'];
export type PlaylistShareData = {
  title: string;
  owner: string;
  cover?: string | null;
  coverArt?: CoverArt | null;
  colour?: string;
  tracks: { id: string; title: string; artist: string; artwork: string | null }[];
};

export function creatorPlaylistShareLink(username: string, curatedId?: string) {
  if (!username.trim()) throw new Error('This playlist is no longer available.');
  const query = curatedId ? `playlist=${encodeURIComponent(curatedId)}` : 'view=songs';
  return `https://coverlane.app/artist/${encodeURIComponent(username)}/?${query}`;
}

export function creatorPlaylistShareData(artist: Playlist, curatedId?: string): PlaylistShareData | undefined {
  const curated = artist.creatorPlaylists?.find(p => p.id === curatedId);
  if (curatedId && !curated) return undefined;
  const published = artist.tracks.filter(t => !t.publication || t.publication.status === 'published');
  const tracks = curated ? curated.trackIds.flatMap(id => published.find(t => t.id === id) || []) : published;
  return {
    title: curated?.name || artist.playlistName || artist.name,
    owner: artist.name,
    cover: tracks[0]?.artwork || artist.avatar,
    colour: tracks[0]?.color,
    tracks: tracks.slice(0, 4).map(track => ({ id: track.id, title: track.title, artist: artist.name, artwork: track.artwork })),
  };
}

export function collectionPlaylistShareData(collection: Collection, resolved: Playlist, creators: Playlist[], owner: string): PlaylistShareData {
  return {
    title: collection.name,
    owner: owner.trim() || 'a Coverlane listener',
    cover: collection.coverImage || resolved.tracks[0]?.artwork,
    coverArt: collection.coverArt,
    colour: collection.coverArt?.color || resolved.tracks[0]?.color,
    tracks: resolved.tracks.slice(0, 4).map(track => ({
      id: `${track.creatorUsername}/${track.id}`, title: track.title, artwork: track.artwork,
      artist: creators.find(p => p.username === track.creatorUsername)?.name || track.creatorUsername || 'Coverlane artist',
    })),
  };
}

export function playlistStoryColors(tone: PlaylistStoryTone, colour?: string): [string, string] {
  const base = /^#[\da-f]{6}$/i.test(colour || '') ? colour! : '#494949';
  return tone === 'colour' ? [base, base] : tone === 'gradient' ? [base, '#111111'] : ['#131313', '#131313'];
}

export function playlistShareMetrics(width: number, height: number, top: number, bottom: number) {
  const panelWidth = Math.min(width - 16, 500);
  const previewHeight = Math.max(110, Math.min(panelWidth, height - top - Math.max(bottom, 16) - 210));
  const trackWidth = Math.min(panelWidth * .8, previewHeight);
  const coverWidth = previewHeight * 9 / 16;
  return { panelWidth, previewHeight, trackWidth, coverWidth, coverOffset: (trackWidth + coverWidth) / 2 + 20 };
}

export function playlistArtworkFiles(data: PlaylistShareData, layout: PlaylistStoryLayout) {
  return [...new Set([data.coverArt ? null : data.cover, ...(layout === 'tracks' ? data.tracks.map(t => t.artwork) : [])].filter((file): file is string => !!file))];
}
