export type Track = {
  id: string;
  title: string;
  artwork: string;
  duration: number;
  likeCount: number | null;
  viewCount?: number | null;
  rankingMetric?: 'views';
  creatorUsername?: string;
  color?: string;
  sourceUrl?: string;
  hasVideo?: boolean;
  username: string;
  artist: string;
  publishedAt?: string;
};
export type Creator = {
  username: string;
  name: string;
  avatar: string;
  banner?: string;
  playlistName?: string;
  playlistCover?: string | null;
  biography?: string;
  followers?: string;
  tiktokFollowers?: number;
  monthlyListeners: number;
  discoveryEngagement?: number;
  tracks: Track[];
  creatorPlaylists: { id: string; name: string; trackIds: string[]; description?: string; cover?: string | null }[];
};
export type Catalog = {
  /** A creator landing page contains only this creator until discovery is opened. */
  scope?: string;
  /** Discovery songs from every creator; full profiles and Search load on demand. */
  view?: 'home';
  playlists: Creator[];
  artwork?: { expiresAt: number; urls: Record<string, string> };
};
export type Profile = {
  user_id: string;
  display_name: string;
  bio: string;
  avatar_path: string | null;
  banner_path: string | null;
  theme: "dark" | "light" | "system";
};
export type Playlist = {
  id: string;
  name: string;
  description: string;
  track_ids: string[];
  created_at: string;
};
export type Boot = {
  catalog: Catalog | null;
  streaming?: boolean;
  config: {
    supabaseUrl: string;
    supabaseKey: string;
    apiOrigin: string;
    siteUrl: string;
    appStoreUrl?: string;
    installUrl?: string;
  };
  error?: string;
};
export const boot: Boot = JSON.parse(
  document.getElementById("web-player-data")?.textContent || "{}",
);
export const fmt = (n = 0) =>
  `${Math.floor(n / 60)}:${String(Math.floor(n % 60)).padStart(2, "0")}`;
export const compact = (n = 0) =>
  Intl.NumberFormat("en", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(n);
export const trackKey = (t: Track) => `${t.username}/${t.id}`;
