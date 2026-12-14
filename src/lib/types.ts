export type Track = {
  source?: 'upload';
  uploadId?: string;
  originalArtist?: string;
  viewCount?: number | null;
  rankingMetric?: 'views' | 'likes';
  music?: import('../../supabase/functions/_shared/music-profile').MusicProfile;
  publication?: { kind: 'reel' | 'likely_song' | 'non_song' | 'uncertain'; status: 'published' | 'pending' | 'hidden' | 'deleted'; reason?: string };
  creatorUsername?: string;
  color?: string;
  id: string;
  title: string;
  caption: string;
  duration: number;
  sourceUrl: string;
  publishedAt: string | null;
  likeCount?: number | null;
  likesCheckedAt?: string;
  audio: string;
  artwork: string | null;
  video?: string | null;
  bytes: number;
};

export type CreatorPlaylist = { id: string; name: string; trackIds: string[]; createdAt: string; updatedAt: string };
export type Playlist = {
  source?: 'instagram' | 'tiktok';
  sourceProfileUrl?: string;
  creatorPlaylists?: CreatorPlaylist[];
  playlistName?: string;
  banner?: string | null;
  sync?: { enabled: boolean; mode: 'auto_songs' | 'review'; state?: string; message?: string; lastCheckedAt?: string; nextCheckAt?: string };
  monthlyListeners?: number;
  username: string;
  name: string;
  avatar: string | null;
  biography?: string;
  followers?: string;
  following?: string;
  externalUrl?: string | null;
  tracks: Track[];
  createdAt: string;
  updatedAt: string;
};

export type ImportJob = {
  id: string;
  username: string;
  status: 'queued' | 'discovering' | 'importing' | 'complete' | 'partial' | 'failed' | 'cancelled' | 'interrupted';
  discovered: number;
  processed: number;
  imported: number;
  existing: number;
  failed: { code: string; reason: string }[];
  message: string;
  discoveryComplete?: boolean;
};

export type MediaManifest = { expiresAt: number; urls: Record<string, string> };
export type Library = { playlists: Playlist[]; jobs: ImportJob[]; artwork?: MediaManifest; playback?: MediaManifest };
export const isImporting = (job?: ImportJob | null) => !!job && ['queued', 'discovering', 'importing'].includes(job.status);
