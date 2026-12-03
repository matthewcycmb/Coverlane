import type { Playlist, Track } from './types';

export type StoryStyle = 'artwork' | 'blue' | 'midnight';
export const STORY_STYLES: StoryStyle[] = ['artwork', 'blue', 'midnight'];
export const STORY_VIDEO_SECONDS = 15;

export function songShareLink(track: Pick<Track, 'id' | 'creatorUsername'>, artist: Pick<Playlist, 'username'>) {
  const username = track.creatorUsername || artist.username;
  if (!username || !track.id) throw new Error('This song is no longer available to share.');
  return `https://coverlane.app/artist/${encodeURIComponent(username)}/?track=${encodeURIComponent(track.id)}`;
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
export function sharePanelMetrics(width: number, height: number, top: number, bottom: number) {
  const panelWidth = Math.min(width - 16, 500);
  const panelHeight = Math.min(height - top - 16, height * 0.8);
  const previewHeight = Math.max(120, Math.min(panelWidth * 1.03, panelHeight - 190 - bottom));
  return { panelWidth, panelHeight, previewHeight, previewWidth: previewHeight * 9 / 16 };
}
export function sharingCancelled(error: unknown) {
  const message = error instanceof Error ? error.message : String(error);
  return /cancelled|canceled|user did not share/i.test(message);
}
