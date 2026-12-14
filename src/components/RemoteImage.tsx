import { useContext, useEffect, useRef, useState } from 'react';
import { Image, type ImageProps } from 'expo-image';
import { View } from 'react-native';
import { mediaUrl } from '../lib/api';
import { useLibrary } from '../lib/library';
import { usePreferences } from '../lib/preferences';
import { artworkQueue, type ArtworkPriority } from '../lib/artwork-queue';
import { ArtworkFocus } from './ArtworkScope';
import { CreatorArtwork } from '../lib/creator-artwork';

// One image pipeline for avatars, banners, tiles and playback covers. A stable
// key survives short-lived Storage signatures and cold process restarts.
export function RemoteImage({ file, transition, enabled = true, ...props }: Omit<ImageProps, 'source'> & { file: string; enabled?: boolean }) {
  const { library } = useLibrary();
  const { reduceMotion } = usePreferences();
  const focused = useContext(ArtworkFocus);
  const privateArtwork = useContext(CreatorArtwork);
  const fallback = mediaUrl(file)!;
  const prepared = privateArtwork.urls[file] || library.artwork?.urls[file];
  // Imported avatars can be overwritten under the same name. Song posters and
  // uploaded owner photos use versioned/unique filenames already.
  const revision = library.playlists.find(p => p.avatar === file || p.banner === file)?.updatedAt || '';
  const cacheKey = `${fallback}:${revision}`;
  return <QueuedImage key={cacheKey} {...props} file={file} cacheKey={cacheKey} uri={prepared || fallback} fallback={fallback}
    expiresAt={privateArtwork.urls[file] ? privateArtwork.expiresAt : library.artwork?.expiresAt || 0} active={focused.active && enabled} epoch={focused.epoch} transition={reduceMotion ? 0 : transition ?? 120} />;
}

function QueuedImage({ file, cacheKey, uri, expiresAt, fallback, active, epoch, priority = 'normal', onLoad, onError, ...props }: Omit<ImageProps, 'source'> & { file: string; cacheKey: string; uri: string; expiresAt: number; fallback: string; active: boolean; epoch: number }) {
  const latest = useRef({ uri, expiresAt, fallback });
  useEffect(() => { latest.current = { uri, expiresAt, fallback }; }, [uri, expiresAt, fallback]);
  const job = useRef<{ ticket: object; handle: ReturnType<typeof artworkQueue.request> } | null>(null);
  const [attempt, setAttempt] = useState<{ ticket: object; uri: string; epoch: number; status: 'loading' | 'loaded' | 'failed' } | null>(null);
  const loaded = attempt?.status === 'loaded';
  const failedEpoch = attempt?.status === 'failed' ? attempt.epoch : null;
  const loadPriority: ArtworkPriority = priority || 'normal';
  useEffect(() => {
    // A failure can retry on the next visit, without a render/retry loop while
    // the same screen is open. Successful images keep their original source.
    if (!active || loaded || failedEpoch === epoch) return;
    const ticket = {};
    let alive = true;
    const handle = artworkQueue.request('normal', () => {
      const source = latest.current;
      if (alive) setAttempt({ ticket, epoch, status: 'loading', uri: source.expiresAt > Date.now() + 5000 ? source.uri : source.fallback });
    });
    job.current = { ticket, handle };
    return () => { alive = false; handle.cancel(); if (job.current?.ticket === ticket) job.current = null; };
  }, [active, epoch, loaded, failedEpoch]);
  useEffect(() => { job.current?.handle.prioritize(loadPriority); }, [loadPriority, active, epoch, loaded, failedEpoch]);
  const show = !!attempt && (loaded || active && attempt.epoch === epoch && attempt.status !== 'failed');
  // Unmount pending native images on blur. A null source alone does not cancel
  // the in-flight SDWebImage operation in this Expo Image version.
  if (!show) return <View style={props.style} testID={props.testID} />;
  // Keep a successful source mounted when its screen blurs or its five-minute
  // signature rotates. Reloading every catalog refresh defeats the native cache.
  return <Image {...props} source={{ uri: attempt.uri, cacheKey }} priority={loadPriority}
    loading="eager" cachePolicy="memory-disk" contentFit="cover" recyclingKey={file}
    onLoad={event => {
      if (!attempt || job.current?.ticket !== attempt.ticket) return;
      job.current?.handle.finish(); setAttempt({ ...attempt, status: 'loaded' }); onLoad?.(event);
    }} onError={event => {
      if (!attempt || !show || job.current?.ticket !== attempt.ticket) return;
      if (attempt.uri !== fallback) { setAttempt({ ...attempt, uri: fallback }); return; }
      job.current?.handle.finish(); setAttempt({ ...attempt, status: 'failed' }); onError?.(event);
    }} />;
}
