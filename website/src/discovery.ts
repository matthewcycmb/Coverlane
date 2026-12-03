import type { Creator, Track } from "./types";
import { engagementCount } from "../lib/engagement.mjs";

export type ArtistPlaylist = {
  username: string;
  name: string;
  tracks: Track[];
  likes: number;
};

// Public collections use the same top-15 pool as Home recommendations.
// Rank by each creator's configured metric; listener playlists remain private.
export function artistPlaylists(creators: Creator[]): ArtistPlaylist[] {
  return creators
    .flatMap((creator) => {
      const tracks = creator.tracks.slice(0, 15);
      return tracks.length
        ? [{
            username: creator.username,
            name: `Best of ${creator.name}`,
            tracks,
            likes: tracks.reduce((total, track) => total + Math.max(0, engagementCount(track)), 0),
          }]
        : [];
    })
    .sort((a, b) => b.likes - a.likes || a.username.localeCompare(b.username));
}
