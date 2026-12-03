import type { Playlist, Track } from './types';

// Playback queues and saved search/history entries can outlive a catalog
// refresh. Resolve artwork by creator + Reel ID instead of retaining old URLs.
export function currentTrack(playlists: Playlist[], track: Track, username?: string): Track {
  const owner = track.creatorUsername || username;
  const latest = playlists.find(p => p.username === owner)?.tracks.find(t => t.id === track.id);
  return latest && latest !== track ? { ...track, ...latest } : track;
}

export function currentEntryArtwork(playlists: Playlist[], entry: { kind?: string; username?: string; trackId?: string }): string | null {
  const profile = playlists.find(p => p.username === entry.username);
  if (!profile) return null;
  return entry.kind === 'artist' ? profile.avatar : profile.tracks.find(t => t.id === entry.trackId)?.artwork ?? null;
}
