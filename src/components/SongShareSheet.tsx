import type { Playlist, Track } from '../lib/types';
import { StoryShareSheet } from './StoryShareSheet';

export function SongShareSheet({ track, artist }: { track: Track; artist: Playlist }) {
  return <StoryShareSheet track={track} artist={artist} />;
}
