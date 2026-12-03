// Add a public creator's Instagram username here to include them in the chart.
export const LEADERBOARD_USERNAMES = [
  'lgrxl_ar',
  'tkwngroove',
  'drumvibes.1',
  'meandmyguittarrr',
  '_aaibelll__',
];

export const LEADERBOARD_DESCRIPTION = 'Ranked by unique listeners who played a creator’s music on Coverlane in the last 30 days. Previews count, and ties share a rank.';

/** @param {import('../src/types').Creator[]} creators */
export function rankCreators(creators) {
  const included = new Set(LEADERBOARD_USERNAMES);
  const sorted = creators.filter(creator => included.has(creator.username))
    .sort((a, b) => b.monthlyListeners - a.monthlyListeners || a.username.localeCompare(b.username, 'en'));
  let rank = 0;
  return sorted.map((creator, index) => {
    if (!index || creator.monthlyListeners !== sorted[index - 1].monthlyListeners) rank = index + 1;
    return { creator, rank };
  });
}
