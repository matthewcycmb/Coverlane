import { File, FileMode, Paths } from 'expo-file-system';
import { fetch as expoFetch } from 'expo/fetch';
import { Platform } from 'react-native';
import { supabase } from './auth-client';
import config from './auth-config.json';
import { authStorage } from './auth-storage';
import { resumableUpload } from './resumable-upload';

export type CoverUpload = {
  id: string; user_id: string; username: string; title: string; original_artist: string;
  status: 'uploading' | 'queued' | 'processing' | 'published' | 'failed' | 'cancelled';
  video_bytes: number; image_bytes: number; video_type: string; image_type: string;
  error: string | null; created_at: string; published_at: string | null; seen_at: string | null;
};
export type UploadFile = { uri: string; size: number; type: string; name: string };
export type LocalUpload = { id: string; username: string; title: string; originalArtist: string; video: UploadFile; image: UploadFile; urls: { video?: string; image?: string }; done: { video?: boolean; image?: boolean } };
export const uploadTrackId = (id: string) => `upload-${id.replaceAll('-', '')}`;
const key = (userId: string) => `coverlane.uploads.${userId}`;
export async function uploadHeaders(userId: string) {
  const { data, error } = await supabase.auth.getSession();
  if (error) throw error;
  if (!data.session || data.session.user.id !== userId) throw new Error('Your account changed. Sign in again.');
  return { apikey: config.supabaseKey, Authorization: `Bearer ${data.session.access_token}` };
}
export async function coverUploadRequest<T>(userId: string, route: string, body?: object): Promise<T> {
  const r = await fetch(`${config.supabaseUrl}/functions/v1/cover-upload/${route}`, { method: body === undefined ? 'GET' : 'POST', headers: { ...await uploadHeaders(userId), 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(20000) });
  const result = await r.json();
  if (!r.ok) throw new Error(result.error || 'Your upload is saved. Please try again.');
  return result;
}
export async function readLocalUploads(userId: string): Promise<LocalUpload[]> {
  try { return JSON.parse(await authStorage.getItem(key(userId)) || '[]'); } catch { return []; }
}
export const saveLocalUploads = (userId: string, rows: LocalUpload[]) => authStorage.setItem(key(userId), JSON.stringify(rows));
export async function stageUploadFile(file: UploadFile, id: string, kind: 'video'|'image'): Promise<UploadFile> {
  if (Platform.OS === 'web') throw new Error('Open Coverlane on your phone to upload a cover.');
  const source = new File(file.uri);
  const destination = new File(Paths.document, `cover-upload-${id}-${kind}`);
  if (!destination.exists) await source.copy(destination);
  return { ...file, uri: destination.uri, size: destination.size };
}
export async function removeUploadFiles(job: LocalUpload) {
  for (const file of [job.video, job.image]) {
    // Never remove the user's Photos original, only our private staged copies.
    if (file.uri.startsWith(Paths.document.uri) && file.uri.includes(`/cover-upload-${job.id}-`)) {
      const local = new File(file.uri); if (local.exists) await local.delete();
    }
  }
}
export async function transferCover(userId: string, job: LocalUpload, save: () => Promise<void>, progress: (fraction: number) => void, signal: AbortSignal) {
  const endpoint = `${config.supabaseUrl.replace('.supabase.co', '.storage.supabase.co')}/storage/v1/upload/resumable`;
  const total = job.video.size + job.image.size; let transferred = 0;
  for (const kind of ['video','image'] as const) {
    const file = job[kind];
    if (!job.done[kind]) {
      const handle = new File(file.uri).open(FileMode.ReadOnly);
      try {
        await resumableUpload({ endpoint, path: `${userId}/${job.id}/${kind}`, type: file.type, size: file.size, url: job.urls[kind],
          headers: () => uploadHeaders(userId), read: async (offset, length) => { handle.offset = offset; return handle.readBytes(length); },
          remember: async url => { job.urls[kind] = url; await save(); }, progress: bytes => progress((transferred+bytes)/total), signal,
          request: expoFetch as typeof fetch });
        job.done[kind] = true; await save();
      } finally { handle.close(); }
    }
    transferred += file.size; progress(transferred/total);
  }
  signal.throwIfAborted();
  await coverUploadRequest(userId, 'complete', { id: job.id });
}
