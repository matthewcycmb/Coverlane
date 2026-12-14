import type { Playlist, Track } from './types';

export type StoryStyle = 'artwork' | 'blue' | 'midnight' | 'transparent';
export const STORY_STYLES: StoryStyle[] = ['artwork', 'blue', 'midnight', 'transparent'];
export const PROFILE_STORY_STYLES: StoryStyle[] = ['artwork', 'blue', 'midnight'];
export function profileStoryArtwork(artist: Pick<Playlist, 'avatar' | 'banner' | 'tracks'>) {
  return { banner: artist.banner || artist.tracks.find(track => track.artwork)?.artwork || artist.avatar || null, avatar: artist.avatar || null };
}
export const STORY_VIDEO_SECONDS = 15;
export const STORY_EXPORT = { width: 1080, height: 1920, stickerWidth: 1080, renderWidth: 360 } as const;
export type SongStoryMedia = 'cover' | 'video';
export type StoryCoverFrame = [number, number, number, number, number];
// iOS view-shot returns a bare path; AVFoundation needs an explicit file URL.
export function storyCaptureFileURL(uri: string) {
  return uri.startsWith('/') ? `file://${uri}` : uri;
}
export function storyCoverFrame(layout: { x: number; y: number; width: number; height: number }, canvasWidth: number): StoryCoverFrame {
  const scale = STORY_EXPORT.width / canvasWidth;
  const frame: StoryCoverFrame = [layout.x * scale, layout.y * scale, layout.width * scale, layout.height * scale, 4 * (canvasWidth * .84 / 280) * scale];
  if (!frame.every(Number.isFinite) || frame[0] < 0 || frame[1] < 0 || frame[2] <= 0 || frame[3] <= 0 || frame[0] + frame[2] > STORY_EXPORT.width || frame[1] + frame[3] > STORY_EXPORT.height) throw new Error('The sharing card is still loading. Please try again.');
  return frame;
}

// Give the narrower sticker enough native pixels before snapshotting, too.
export function storyRenderWidth(pixelRatio: number) {
  return Math.max(STORY_EXPORT.renderWidth, Math.ceil(STORY_EXPORT.stickerWidth / Math.max(1, pixelRatio) / 0.84));
}

// iOS view-shot dimensions are points; Android accepts output pixels.
export function storyCaptureSize(width: number, height: number, pixelRatio: number, platform: string) {
  const scale = platform === 'ios' ? Math.max(1, pixelRatio) : 1;
  return { width: width / scale, height: height / scale };
}

export function songShareLink(track: Pick<Track, 'id' | 'creatorUsername'>, artist: Pick<Playlist, 'username'>) {
  const username = track.creatorUsername || artist.username;
  if (!username || !track.id) throw new Error('This song is no longer available to share.');
  return `https://coverlane.app/artist/${encodeURIComponent(username)}/?track=${encodeURIComponent(track.id)}`;
}
export function profileShareLink(artist: Pick<Playlist, 'username'>) {
  const username = artist.username?.trim();
  if (!username) throw new Error('This profile is no longer available to share.');
  return `https://coverlane.app/artist/${encodeURIComponent(username)}/`;
}
export function profileStoryColors(style: StoryStyle, tone?: string): [string, string] {
  const color = /^#[\da-f]{6}$/i.test(tone || '') ? tone! : '#486d9d';
  if (style === 'blue') return [color, color];
  return style === 'midnight' ? ['#24262b', '#101114'] : ['#272b32', '#111111'];
}
export function storyColors(style: StoryStyle, tone?: string): [string, string] {
  const color = /^#[\da-f]{6}$/i.test(tone || '') ? tone! : '#41638e';
  if (style === 'blue') return ['#90B8F0', '#486d9d'];
  if (style === 'midnight') return [color, '#101318'];
  return ['#272b32', '#111111'];
}
export function isMetaAppId(value: unknown): value is string {
  return typeof value === 'string' && /^\d{8,20}$/.test(value);
}
export function sharePanelMetrics(width: number, height: number, top: number, bottom: number, extraControls = 0) {
  const panelWidth = Math.min(width - 16, 500);
  const panelHeight = Math.min(height - top - 16, height * 0.8);
  const previewHeight = Math.max(120, Math.min(panelWidth * 1.03, panelHeight - 190 - bottom - extraControls));
  return { panelWidth, panelHeight, previewHeight, previewWidth: previewHeight * 9 / 16 };
}
export function sharingCancelled(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  return /cancelled|canceled|user did not share/i.test(message);
}
