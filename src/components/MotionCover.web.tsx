import { useEffect, useRef, useState } from 'react';
import { VideoSync } from '../lib/videoSync';

export default function MotionCover({ source, playing, seconds, visible = true }: { source: string; playing: boolean; seconds?: number; visible?: boolean; priority?: number }) {
  const ref = useRef<HTMLVideoElement>(null); const [ready, setReady] = useState(false);
  const sync = useRef<VideoSync | null>(null);
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    sync.current = new VideoSync({
      get currentTime() { return video.currentTime; }, set currentTime(value) { video.currentTime = value; },
      get status() { return video.readyState >= 3 ? 'readyToPlay' : 'loading'; },
      get bufferedPosition() { return video.buffered.length ? video.buffered.end(video.buffered.length - 1) : 0; },
      play: () => { void video.play().catch(() => {}); }, pause: () => video.pause(),
    });
    return () => { video.pause(); sync.current = null; };
  }, [source]);
  useEffect(() => {
    const video = ref.current;
    const align = () => sync.current?.update(playing, seconds);
    align(); video?.addEventListener('canplay', align);
    return () => video?.removeEventListener('canplay', align);
  }, [source, playing, seconds]);
  return <video ref={ref} data-testid="video-cover" src={source} preload="auto" muted playsInline loop controls={false} onLoadedData={() => setReady(true)} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', pointerEvents: 'none', opacity: ready && visible ? 1 : 0 }} />;
}
