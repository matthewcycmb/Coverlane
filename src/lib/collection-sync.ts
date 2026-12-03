import { supabase } from './auth-client';
import { localStorage } from './storage';

export type CollectionChange = { kind: 'create'; id: string; name: string; tracks: string[] } | { kind: 'rename'; id: string; name: string } | { kind: 'delete'; id: string } | { kind: 'tracks'; id: string; tracks: string[] } | { kind: 'track'; id: string; track: string; adding: boolean } | { kind: 'follow'; username: string; following: boolean };
export function collectionSync(userId: string) {
  const key = `coverlane.collection-outbox.${userId}`;
  let pending: { id: number; change: CollectionChange }[] = [];
  try { pending = JSON.parse(localStorage.get(key) || '[]'); } catch { /* No saved writes. */ }
  let active = true; let running: Promise<void> | null = null; let sequence = Date.now();
  const save = () => localStorage.set(key, JSON.stringify(pending));
  const apply = async (c: CollectionChange) => {
    // Guard every queued write against an account switch, even if a component
    // was unmounted while its network request was in flight.
    const { data } = await supabase.auth.getSession();
    if (!active || data.session?.user.id !== userId) throw new Error('Account changed.');
    if (c.kind === 'create') return supabase.from('cl_playlists').upsert({ id: c.id, user_id: userId, name: c.name, track_ids: c.tracks });
    if (c.kind === 'rename') return supabase.from('cl_playlists').update({ name: c.name }).eq('id', c.id).eq('user_id', userId);
    if (c.kind === 'delete') return supabase.from('cl_playlists').delete().eq('id', c.id).eq('user_id', userId);
    if (c.kind === 'tracks') return supabase.from('cl_playlists').update({ track_ids: c.tracks }).eq('id', c.id).eq('user_id', userId);
    if (c.kind === 'follow') return c.following ? supabase.from('cl_follows').upsert({ user_id: userId, username: c.username }) : supabase.from('cl_follows').delete().eq('user_id', userId).eq('username', c.username);
    if (c.id === 'liked-songs') return c.adding ? supabase.from('cl_likes').upsert({ user_id: userId, track_id: c.track }) : supabase.from('cl_likes').delete().eq('user_id', userId).eq('track_id', c.track);
    return supabase.rpc('cl_playlist_track', { playlist: c.id, track: c.track, adding: c.adding });
  };
  const flush = (): Promise<void> => {
    if (running) return running;
    running = (async () => {
      while (active && pending.length) {
        const item = pending[0], result = await apply(item.change);
        if (result.error) throw result.error;
        pending = pending.filter(p => p.id !== item.id); save();
      }
    })().finally(() => { running = null; });
    return running;
  };
  return { flush, stop: () => { active = false; }, pending: () => pending.length, enqueue: (change: CollectionChange) => { pending.push({ id: ++sequence, change }); save(); void flush().catch(() => {}); } };
}
