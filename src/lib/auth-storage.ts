import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

// Keychain values are small on some iOS versions. Commit a manifest only after
// all UTF-16 chunks are durable, so a killed app never restores half a session.
const size = 480;
const options = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };
type Manifest = { generation: string; count: number };
async function manifest(key: string): Promise<Manifest | null> {
  const raw = await SecureStore.getItemAsync(key);
  if (!raw) return null;
  try { const m = JSON.parse(raw); return typeof m.generation === 'string' && /^[\w-]+$/.test(m.generation) && Number.isInteger(m.count) && m.count > 0 && m.count < 512 ? m : null; } catch { return null; }
}
async function cleanup(key: string, m: Manifest | null) {
  if (m) await Promise.all(Array.from({ length: m.count }, (_, i) => SecureStore.deleteItemAsync(`${key}.${m.generation}.${i}`)));
}
export const authStorage = {
  async getItem(key: string): Promise<string | null> {
    if (Platform.OS === 'web') return typeof window === 'undefined' ? null : window.localStorage.getItem(key);
    const m = await manifest(key); if (!m) return null;
    const parts = await Promise.all(Array.from({ length: m.count }, (_, i) => SecureStore.getItemAsync(`${key}.${m.generation}.${i}`)));
    return parts.some(p => p === null) ? null : parts.join('');
  },
  async setItem(key: string, value: string) {
    if (Platform.OS === 'web') { window.localStorage.setItem(key, value); return; }
    const previous = await manifest(key);
    const m = { generation: `${Date.now()}-${Math.random().toString(36).slice(2)}`, count: Math.ceil(value.length / size) || 1 };
    try {
      for (let i = 0; i < m.count; i++) await SecureStore.setItemAsync(`${key}.${m.generation}.${i}`, value.slice(i * size, (i + 1) * size), options);
      await SecureStore.setItemAsync(key, JSON.stringify(m), options);
    } catch (error) { await cleanup(key, m).catch(() => {}); throw error; }
    await cleanup(key, previous).catch(() => {});
  },
  async removeItem(key: string) {
    if (Platform.OS === 'web') { window.localStorage.removeItem(key); return; }
    const m = await manifest(key); await SecureStore.deleteItemAsync(key); await cleanup(key, m);
  },
};
