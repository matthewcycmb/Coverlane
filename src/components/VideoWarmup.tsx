import { useEffect } from 'react';
import { usePlayer } from '../lib/player';
import { mediaUrl } from '../lib/api';
import { coverVideos } from '../lib/nativeCoverVideos';

export default function VideoWarmup() {
  const { track, status, playbackRequested } = usePlayer();
  const busy = playbackRequested && (!status.isLoaded || status.isBuffering);
  // Audio receives bandwidth first. Do not download an entire second video
  // while the current song is still establishing its audio buffer.
  const source = !busy && status.isLoaded ? mediaUrl(track?.video) : undefined;
  useEffect(() => { coverVideos.setAudioPriority(busy); return () => coverVideos.setAudioPriority(false); }, [busy]);
  useEffect(() => {
    const leases = [source].filter((url): url is string => !!url).map(url => coverVideos.acquire(url, null));
    return () => leases.forEach(lease => lease.release());
  }, [source]);
  return null;
}
