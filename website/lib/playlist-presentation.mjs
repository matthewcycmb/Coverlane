/** @param {number} seconds */
export function playlistDuration(seconds) {
  const minutes = Math.max(seconds > 0 ? 1 : 0, Math.floor(seconds / 60));
  const hours = Math.floor(minutes / 60);
  return hours ? `${hours} hr${minutes % 60 ? ` ${minutes % 60} min` : ''}` : `${minutes} min`;
}

/** A muted artwork color, shared by the initial HTML and the player.
 * @param {string | undefined} color
 */
export function playlistTone(color) {
  const hex = color && /^#[\da-f]{6}$/i.test(color) ? color.slice(1) : '786f62';
  return '#' + [0, 2, 4].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * 0.8).toString(16).padStart(2, '0')).join('');
}
