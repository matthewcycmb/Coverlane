import { getLocales } from 'expo-localization';
import { supabase } from './auth-client';
import config from './auth-config.json';
import type { MusicRef } from '../../supabase/functions/_shared/recommendation-engine';
export async function remoteRecommendations(surface: 'home' | 'playlist', session: number, seeds: MusicRef[] = [], name = ''): Promise<MusicRef[]> {
  const auth = await supabase.auth.getSession();
  if (!auth.data.session) return [];
  const response = await fetch(`${config.supabaseUrl}/functions/v1/recommendations`, { method: 'POST', headers: { apikey: config.supabaseKey, Authorization: `Bearer ${auth.data.session.access_token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ deviceMarket: { region: getLocales()[0]?.regionCode, language: getLocales()[0]?.languageCode }, surface, session: session | 0, seeds, name }), signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error('Recommendations unavailable');
  const result = await response.json();
  if (!Array.isArray(result.songs)) throw new Error('Invalid recommendations');
  return result.songs;
}
