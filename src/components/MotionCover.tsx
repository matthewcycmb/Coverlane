import { useEffect, useState, useSyncExternalStore } from 'react';
import { StyleSheet, View } from 'react-native';
import { VideoView } from 'expo-video';
import { coverVideos } from '../lib/nativeCoverVideos';

type Lease = ReturnType<typeof coverVideos.acquire>;
type Props = { source: string; playing: boolean; seconds?: number; visible?: boolean; priority?: number };
const noSubscribe = () => () => {};
const notVisible = () => false;
export default function MotionCover({ source, playing, seconds, visible = true, priority = 1 }: Props) {
  const [lease, setLease] = useState<Lease>();
  useEffect(() => {
    const next = coverVideos.acquire(source, priority);
    // Acquire native resources after commit, never during render.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLease(next);
    return () => next.release();
  }, [source, priority]);
  const ownsSurface = useSyncExternalStore(lease?.subscribe ?? noSubscribe, lease?.visible ?? notVisible, notVisible);
  return lease && ownsSurface ? <VideoSurface lease={lease} playing={playing} seconds={seconds} visible={visible} /> : null;
}
function VideoSurface({ lease, playing, seconds, visible }: { lease: Lease; playing: boolean; seconds?: number; visible: boolean }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const align = () => {
      lease.sync.update(playing, seconds);
      if (lease.video.status === 'error') lease.retry();
    };
    align();
    let active = true;
    const subscription = lease.video.addListener('statusChange', () => {
      // Native statusChange can arrive before the shared status property has
      // changed. Align after that update, using the current audio position.
      queueMicrotask(() => { if (active) align(); });
    });
    return () => { active = false; subscription.remove(); };
  }, [lease, playing, seconds]);
  return <View pointerEvents="none" testID="video-cover" style={[StyleSheet.absoluteFill, { opacity: ready && visible ? 1 : 0 }]}><VideoView player={lease.video} nativeControls={false} contentFit="cover" surfaceType="textureView" onFirstFrameRender={() => setReady(true)} style={StyleSheet.absoluteFill} /></View>;
}
