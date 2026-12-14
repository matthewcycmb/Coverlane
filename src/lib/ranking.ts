import { engagementCount } from '../../supabase/functions/_shared/catalog.mjs';
import type { Track } from './types';

export function comparePopularity(a: Track, b: Track) {
  return engagementCount(b) - engagementCount(a)
    || (b.publishedAt ?? '').localeCompare(a.publishedAt ?? '')
    || a.id.localeCompare(b.id);
}
export function formatLikes(count?: number | null, locale = 'en') {
  return count == null ? '—' : new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 1 }).format(count);
}

export { engagementCount, usesViewRanking } from '../../supabase/functions/_shared/catalog.mjs';
export const formatEngagement = (track: Track, locale = 'en') => formatLikes(engagementCount(track) < 0 ? null : engagementCount(track), locale);
