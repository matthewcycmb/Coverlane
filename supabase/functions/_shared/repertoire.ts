// Conservative original-work hints. These identify repertoire, not the language
// sung in a particular cover. Ambiguous one-word names deliberately stay unknown.
// Explicit/reviewed singing-language labels take precedence in region-preferences.
export function repertoireLanguages(title: string): string[] {
  const normalize = (value: string) => value.normalize('NFKC').toLowerCase().replace(/[’‘]/g, "'").replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const text = ` ${normalize(title)} `;
  const names: Record<string,string[]> = {
    en: ['treat you better', 'the one that got away', 'one of the girls', 'let the world burn', 'slipping through my fingers', 'hotel california', 'there s nothing holding me back', 'i wanna be yours', 'do i wanna know', 'sweater weather', 'rewrite the stars', 'my love mine all mine', 'just give me a reason', 'highway to hell', 'as long as you love me', 'you re still the one', 'house of balloons', 'bring me to life', 'no 1 party anthem', 'can t help falling in love', 'smells like teen spirit', 'i really want to stay at your house'],
    hi: ['chammak challo', 'tum hi ho', 'tujhe kitna chahne lage', 'agar tum saath ho', 'shayad', 'kesariya'],
    ja: ['shinunoga e wa', 'shinungawa e wa', 'renai circulation'],
    ko: ['봄눈'],
  };
  const result = Object.entries(names).filter(([, songs]) => songs.some(song => text.includes(` ${normalize(song)} `))).map(([language]) => language);
  if (text.includes(' spring snow ') && /10\s?cm/i.test(title)) result.push('ko');
  // An explicitly translated version cannot inherit the original language.
  // Its vocal language must come from a reviewed/audio label or explicit metadata.
  if (/\b(?:english|hindi|tamil|telugu|punjabi|korean|japanese|chinese|spanish|french|portuguese)\s+(?:version|translation)\b/i.test(title)) return [];
  // Do not label a mashup English just because one component was recognized.
  if (/\bmash\s?up\b|\sx\s|\s\+\s/i.test(title) && result.length < 2) return [];
  // Titles may state a translation. Keep origin separately; regional matching
  // considers an explicit singing-language label before this work-level hint.
  return result;
}
