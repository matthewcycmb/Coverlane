import Constants from 'expo-constants';
import { Platform } from 'react-native';
import type { ImportJob, Library, Playlist, MediaManifest } from './types';
import { translateDevice } from './i18n';
import { apiBaseURL } from './api-url';

function host() {
  if (Platform.OS === 'web' && typeof window !== 'undefined') return window.location.hostname;
  return Constants.expoConfig?.hostUri?.split(':')[0] || 'localhost';
}

export const API_URL = apiBaseURL({ configured: process.env.EXPO_PUBLIC_API_URL, platform: Platform.OS, development: __DEV__, hostname: host(), port: process.env.EXPO_PUBLIC_API_PORT });
const token = process.env.EXPO_PUBLIC_API_TOKEN || '';

let creatorSession: string | null = null;
export const setCreatorSession = (value: string | null) => { creatorSession = value; };

class ServiceError extends Error {
  constructor(message: string, readonly retryable: boolean) { super(message); }
}
type ReadCache<T> = { value?: T; etag?: string };
const libraryCache: ReadCache<Library> = {};

export async function request<T>(route: string, body?: object, cache?: ReadCache<T>): Promise<T> {
  // Only reads are replayable: a timed-out write may already have succeeded.
  const attempts = body ? 1 : 3;
  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      const response = await fetch(`${API_URL}${route}`, {
        method: body ? 'POST' : 'GET',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, ...(creatorSession ? { 'X-Creator-Session': creatorSession } : {}), ...(cache?.etag && cache.value ? { 'If-None-Match': cache.etag } : {}) },
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(12000),
      });
      if (response.status === 304 && cache?.value) return cache.value;
      if (!response.ok) {
        const transient = [408, 429, 500, 502, 503, 504].includes(response.status);
        const data = await response.json().catch(() => null);
        throw new ServiceError(data?.error || (transient ? 'Coverlane is temporarily unavailable. Please try again shortly.' : 'This request could not be completed.'), transient);
      }
      // Body download/decoding can also fail after HTTP headers arrive.
      const data = await response.json() as T;
      if (cache) { cache.value = data; cache.etag = response.headers.get('etag') || undefined; }
      return data;
    } catch (error) {
      if (error instanceof ServiceError && !error.retryable) throw error;
      if (attempt === attempts - 1) {
        if (error instanceof ServiceError) throw error;
        throw new Error('Connection interrupted. Please check your connection and try again.');
      }
      await new Promise(resolve => setTimeout(resolve, 400 * 2 ** attempt));
    }
  }
  throw new Error('Coverlane is temporarily unavailable.');
}

export const api = {
  prepareAudio: (username: string) => request<MediaManifest>(`/api/playback/${encodeURIComponent(username)}`),
  listen: (username: string, trackId: string, listenerId: string) => request<{ monthlyListeners: number }>('/api/listens', { username, trackId, listenerId }),
  library: () => request<Library>('/api/library', undefined, libraryCache),
  playlist: (username: string) => request<Playlist>(`/api/playlists/${encodeURIComponent(username)}`),
  import: (profile: string) => request<ImportJob>('/api/imports', { profile }),
  cancel: (id: string) => request(`/api/imports/${encodeURIComponent(id)}/cancel`, {}),
};

export const mediaUrl = (file?: string | null) => file ? `${API_URL}/media/${encodeURIComponent(file)}?token=${encodeURIComponent(token)}${creatorSession ? `&creator=${encodeURIComponent(creatorSession)}` : ""}` : undefined;
export const clockTime = (seconds: number) => `${Math.floor((Number.isFinite(seconds) ? seconds : 0) / 60)}:${String(Math.floor((Number.isFinite(seconds) ? seconds : 0) % 60)).padStart(2, '0')}`;
export const totalTime = (seconds: number) => seconds >= 3600
  ? translateDevice('{hours} hr {minutes} min', { hours: Math.floor(seconds / 3600), minutes: Math.floor(seconds % 3600 / 60) })
  : translateDevice('{minutes} min', { minutes: Math.max(1, Math.floor((Number.isFinite(seconds) ? seconds : 0) / 60)) });
