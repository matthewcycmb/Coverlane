export const COVER_PALETTES = ['#34547b', '#75536e', '#426b63', '#826047', '#4c4280', '#202735'] as const;
export const COVER_SYMBOLS = ['musical-notes', 'heart', 'moon', 'sparkles', 'headset'] as const;
export type CoverArt = { color: string; symbol: typeof COVER_SYMBOLS[number]; title: string };
export function validCoverArt(value: unknown): value is CoverArt {
  if (!value || typeof value !== 'object') return false;
  const art = value as CoverArt;
  return /^#[0-9a-fA-F]{6}$/.test(art.color) && COVER_SYMBOLS.includes(art.symbol) && typeof art.title === 'string' && art.title.length <= 60;
}
export function photoBytes(base64: string) {
  if (base64.length > 2_796_204) throw new Error('Choose a photo smaller than 2 MB.');
  const binary = atob(base64);
  if (!binary.length || binary.length > 2_097_152) throw new Error('Choose a photo smaller than 2 MB.');
  return Uint8Array.from(binary, c => c.charCodeAt(0)).buffer;
}
