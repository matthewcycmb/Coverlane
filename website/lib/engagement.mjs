/** @param {Partial<import('../src/types').Track>} track */
export const usesViews = track => (track.creatorUsername || track.username) === '_bloodydrums_' && track.rankingMetric === 'views';
/** @param {Partial<import('../src/types').Track>} track */
export function engagementCount(track) {
  const count = usesViews(track) ? track.viewCount : track.likeCount;
  return typeof count === 'number' && Number.isSafeInteger(count) && count >= 0 ? count : -1;
}
/** @param {Partial<import('../src/types').Track>} a @param {Partial<import('../src/types').Track>} b */
export const comparePopularity = (a, b) => engagementCount(b) - engagementCount(a) || (b.publishedAt || '').localeCompare(a.publishedAt || '') || (a.id || '').localeCompare(b.id || '');
