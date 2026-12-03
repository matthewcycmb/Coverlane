export function shade(hex: string | undefined, factor = 0.5): string {
  const value = /^#[0-9a-f]{6}$/i.test(hex || '') ? hex! : '#51424d';
  return '#' + [1, 3, 5].map(i => Math.round(parseInt(value.slice(i, i + 2), 16) * factor).toString(16).padStart(2, '0')).join('');
}
