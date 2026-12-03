// IDs are persisted in onboarding. Keep aliases for existing accounts.
export const COVER_STYLES = [
  { id: 'guitar', name: 'Guitar covers', color: '#34547b', feature: 'instrument:guitar' },
  { id: 'acoustic', name: 'Acoustic', color: '#886347', feature: 'style:acoustic' },
  { id: 'remix', name: 'Remixes', color: '#52449c', feature: 'format:remix' },
  { id: 'indie', name: 'Indie', color: '#4f7765', feature: 'genre:indie' },
  { id: 'pop', name: 'Pop covers', color: '#9b4858', feature: 'genre:pop' },
  { id: 'late', name: 'Late night', color: '#3d4b6d', feature: 'mood:chill' },
  { id: 'rock', name: 'Rock', color: '#704c42', feature: 'genre:rock' },
  { id: 'mashup', name: 'Mashups', color: '#526e80', feature: 'format:mashup' },
  { id: 'chill', name: 'Chill', color: '#466d70', feature: 'mood:chill' },
];
export const LEGACY_COVER_STYLES = [
  { id: 'piano', name: 'Piano', color: '#676066', feature: 'instrument:piano' },
  { id: 'rnb', name: 'R&B', color: '#725e46', feature: 'genre:rnb' },
];
export const coverStyleId = (id: string) => ({ electric: 'guitar', remixes: 'remix' })[id] || id;
export const coverStyle = (id: string) => [...COVER_STYLES, ...LEGACY_COVER_STYLES].find(s => s.id === coverStyleId(id));
