import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { AppState, Platform } from 'react-native';
import * as Crypto from 'expo-crypto';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useAuth } from './auth';
import { useLibrary } from './library';
import { useCreator } from './creator';
import { coverUploadRequest, readLocalUploads, saveLocalUploads, stageUploadFile, removeUploadFiles, transferCover, uploadTrackId, type CoverUpload, type LocalUpload, type UploadFile } from './cover-upload-client';
import { registerCoverNotifications, setCoverNotificationUser, observeCoverNotificationToken } from './cover-notifications';
import { releasePickedUpload } from './upload-picker-files';

type Draft = { username: string; title: string; originalArtist: string; video: UploadFile; image: UploadFile };
type UploadContext = {
  jobs: CoverUpload[]; localIds: string[]; activeId: string | null; progress: number; error: string; loading: boolean; notifications: boolean | null;
  refresh: () => Promise<void>; start: (draft: Draft) => Promise<void>; resume: (id: string) => Promise<void>;
  retry: (id: string) => Promise<void>; cancel: (id: string) => Promise<void>; seen: (id: string) => Promise<void>; share: (job: CoverUpload) => void;
};
const Context = createContext<UploadContext | null>(null);
export function CoverUploadsProvider({ children }: { children: ReactNode }) {
  const auth = useAuth(); const userId = auth.user?.id;
  const library = useLibrary(), creator = useCreator();
  const [jobs, setJobs] = useState<CoverUpload[]>([]), [localIds, setLocalIds] = useState<string[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null), [progress, setProgress] = useState(0), [error, setError] = useState('');
  const [loading, setLoading] = useState(false), [notifications, setNotifications] = useState<boolean | null>(null);
  const local = useRef<LocalUpload[]>([]), controller = useRef<AbortController | null>(null), mounted = useRef(true), busy = useRef(false);
  const loadingJobs = useRef(false), published = useRef(new Set<string>()), dependencies = useRef({ library, creator });
  useLayoutEffect(() => { dependencies.current = { library, creator }; }, [library, creator]);
  const localReady = useRef<Promise<void>>(Promise.resolve());
  const persist = useCallback(async () => {
    if (!userId) return;
    await saveLocalUploads(userId, local.current);
    if (mounted.current) setLocalIds(local.current.map(j => j.id));
  }, [userId]);
  const discardLocal = useCallback(async (id: string) => {
    const entry = local.current.find(j => j.id === id);
    if (entry) await removeUploadFiles(entry);
    local.current = local.current.filter(j => j.id !== id); await persist();
  }, [persist]);
  const refresh = useCallback(async () => {
    if (!userId || loadingJobs.current) return;
    loadingJobs.current = true; if (mounted.current) setLoading(true);
    try {
      const rows = await coverUploadRequest<CoverUpload[]>(userId, 'list');
      if (!mounted.current) return;
      setJobs(rows);
      for (const job of rows) {
        if (job.status === 'published' && !published.current.has(job.id)) {
          published.current.add(job.id);
          void dependencies.current.library.refresh(); void dependencies.current.creator.refresh().catch(() => {});
        }
        if (!busy.current && !['uploading'].includes(job.status) && local.current.some(l => l.id === job.id)) await discardLocal(job.id);
      }
    } catch (e) { if (mounted.current) setError(e instanceof Error ? e.message : 'Could not load your uploads.'); }
    finally { loadingJobs.current = false; if (mounted.current) setLoading(false); }
  }, [userId, discardLocal]);
  useEffect(() => {
    mounted.current = true; setCoverNotificationUser(userId);
    localReady.current = (async () => {
      if (userId) { const rows = await readLocalUploads(userId); if (mounted.current) { local.current = rows; setLocalIds(rows.map(j => j.id)); } }
    })();
    return () => { mounted.current = false; controller.current?.abort(); setCoverNotificationUser(undefined); };
  }, [userId]);
  const entered = !!userId && !!auth.progress?.completed_at && !auth.recovery;
  const processing = jobs.some(j => ['queued','processing'].includes(j.status));
  useEffect(() => {
    if (!entered || !userId) return;
    void localReady.current.then(refresh);
    void registerCoverNotifications(userId).then(value => { if (mounted.current) setNotifications(value); }).catch(() => {});
    const timer = setInterval(() => { if (AppState.currentState === 'active') void refresh(); }, processing ? 5000 : 30000);
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') void refresh();
      else if (state === 'background') controller.current?.abort(new Error('Upload paused. Return here and tap Resume upload.'));
    });
    return () => { clearInterval(timer); subscription.remove(); };
  }, [entered, userId, refresh, processing]);
  const seen = useCallback(async (id: string) => {
    if (!userId) return;
    await coverUploadRequest(userId, 'seen', { id });
    if (mounted.current) setJobs(rows => rows.map(j => j.id === id ? { ...j, seen_at: new Date().toISOString() } : j));
  }, [userId]);
  const share = useCallback((job: CoverUpload) => {
    void seen(job.id).catch(() => {});
    router.push({ pathname: '/share-song', params: { username: job.username, trackId: uploadTrackId(job.id) } });
  }, [seen]);
  useEffect(() => {
    if (!entered || !userId || Platform.OS === 'web') return;
    let alive = true; const handled = new Set<string>();
    const handle = async (response: Notifications.NotificationResponse | null) => {
      if (!response || !alive) return;
      const data = response.notification.request.content.data || {};
      if (data.type !== 'cover-ready' || data.userId !== userId || typeof data.uploadId !== 'string' || handled.has(data.uploadId)) return;
      handled.add(data.uploadId);
      try {
        const rows = await coverUploadRequest<CoverUpload[]>(userId, 'list');
        const job = rows.find(j => j.id === data.uploadId && j.status === 'published');
        if (alive && job) { share(job); await Notifications.clearLastNotificationResponseAsync(); }
      } catch { handled.delete(data.uploadId); }
    };
    void Notifications.getLastNotificationResponseAsync().then(handle);
    const tap = Notifications.addNotificationResponseReceivedListener(response => void handle(response));
    const received = Notifications.addNotificationReceivedListener(() => void refresh());
    const rotated = observeCoverNotificationToken(userId);
    return () => { alive = false; tap.remove(); received.remove(); rotated.remove(); };
  }, [entered, userId, share, refresh]);
  const transfer = async (entry: LocalUpload) => {
    if (!userId) return;
    controller.current = new AbortController();
    if (mounted.current) { setActiveId(entry.id); setProgress(0); setError(''); }
    try {
      await transferCover(userId, entry, persist, p => { if (mounted.current) setProgress(p); }, controller.current.signal);
      await discardLocal(entry.id);
    } catch (e) {
      if (mounted.current) setError(controller.current.signal.aborted ? 'Upload paused. Return here and tap Resume upload.' : e instanceof Error ? e.message : 'Your upload is saved. Please try again.');
    } finally { controller.current = null; busy.current = false; if (mounted.current) { setActiveId(null); await refresh(); } }
  };
  const start = async (draft: Draft) => {
    if (!userId || busy.current) return;
    busy.current = true; setError(''); setActiveId('preparing'); setProgress(0);
    const id = Crypto.randomUUID(); let saved = false;
    const entry: LocalUpload = { ...draft, id, urls: {}, done: {} };
    try {
      await localReady.current;
      const job = await coverUploadRequest<CoverUpload>(userId, 'create', { id, username: draft.username, title: draft.title, originalArtist: draft.originalArtist,
        videoBytes: draft.video.size, imageBytes: draft.image.size, videoType: draft.video.type, imageType: draft.image.type, rightsConfirmed: true });
      if (!mounted.current) throw new Error('Your account changed.');
      entry.video = await stageUploadFile(draft.video, id, 'video');
      entry.image = await stageUploadFile(draft.image, id, 'image');
      local.current.push(entry); await persist(); saved = true;
      await Promise.all([releasePickedUpload(draft.video), releasePickedUpload(draft.image)]);
      if (!mounted.current) throw new Error('Your account changed.');
      setJobs(rows => [job, ...rows]);
      // Request permission in context; denial never blocks publication.
      try { setNotifications(await registerCoverNotifications(userId, true)); } catch { setNotifications(null); }
      if (!mounted.current) throw new Error('Your account changed.');
      router.replace('/cover-uploads');
      await transfer(entry);
    } catch (e) {
      if (!saved) { await coverUploadRequest(userId, 'cancel', { id }).catch(() => {}); await removeUploadFiles(entry).catch(() => {}); }
      if (mounted.current) { setError(e instanceof Error ? e.message : 'Could not start your upload.'); setActiveId(null); }
      busy.current = false;
    }
  };
  const resume = async (id: string) => {
    if (busy.current) return;
    busy.current = true;
    await localReady.current; const entry = local.current.find(j => j.id === id);
    if (!entry) { busy.current = false; setError('The original files are not on this phone. Cancel this upload and select the video again.'); return; }
    await transfer(entry);
  };
  const retry = async (id: string) => { if (userId) { await coverUploadRequest(userId, 'retry', { id }); await refresh(); } };
  const cancel = async (id: string) => {
    if (!userId || busy.current) return;
    await coverUploadRequest(userId, 'cancel', { id }); await discardLocal(id); await refresh();
  };
  return <Context.Provider value={{ jobs, localIds, activeId, progress, error, loading, notifications, refresh, start, resume, retry, cancel, seen, share }}>{children}</Context.Provider>;
}
export function useCoverUploads() { const value = useContext(Context); if (!value) throw new Error('Upload provider missing.'); return value; }
