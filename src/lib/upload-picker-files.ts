import { Directory, File, Paths } from 'expo-file-system';
import { randomUUID } from 'expo-crypto';
import { Platform } from 'react-native';
import type { UploadFile } from './cover-upload-client';

const drafts = () => new Directory(Paths.document, 'coverlane-upload-drafts');

// Android may evict ImagePicker's cache while the next picker is open. Keep
// our selected copies until the upload provider has persisted its staged files.
export async function preservePickedUpload(file: UploadFile): Promise<UploadFile> {
  if (Platform.OS !== 'android') return file;
  const directory = drafts();
  directory.create({ intermediates: true, idempotent: true });
  const extension = file.type.split('/')[1].replace('quicktime', 'mov').replace('jpeg', 'jpg');
  const destination = new File(directory, `${Date.now()}-${randomUUID()}.${extension}`);
  try {
    await new File(file.uri).copy(destination);
    return { ...file, uri: destination.uri, size: destination.size };
  } catch (error) {
    try { if (destination.exists) destination.delete(); } catch { /* Preserve the copy error. */ }
    throw error;
  }
}

export async function releasePickedUpload(file: UploadFile | null) {
  if (Platform.OS !== 'android' || !file) return;
  const prefix = drafts().uri.replace(/\/?$/, '/');
  if (!file.uri.startsWith(prefix)) return;
  try { const local = new File(file.uri); if (local.exists) await local.delete(); } catch { /* A later expiry pass can retry. */ }
}

export async function expirePickedUploads() {
  if (Platform.OS !== 'android') return;
  try {
    const directory = drafts();
    if (!directory.exists) return;
    for (const file of directory.list()) {
      const timestamp = Number(file.name.match(/^(\d+)-[a-f0-9-]+\.(mp4|mov|webm|jpg|png|webp)$/)?.[1]);
      if (file instanceof File && timestamp > 0 && Date.now() - timestamp > 86400000) await file.delete();
    }
  } catch { /* Expiry must not prevent selecting a new file. */ }
}
