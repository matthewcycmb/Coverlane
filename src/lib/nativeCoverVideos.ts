import { createVideoPlayer } from 'expo-video';
import { CoverVideoPool } from './coverVideoPool';

export const coverVideos = new CoverVideoPool(source => {
  const video = createVideoPlayer({ uri: source, useCaching: true });
  video.muted = true;
  video.loop = true;
  video.audioMixingMode = 'mixWithOthers';
  video.staysActiveInBackground = false;
  video.showNowPlayingNotification = false;
  video.bufferOptions = { preferredForwardBufferDuration: 4, waitsToMinimizeStalling: true };
  return video;
}, 2500, async (video, source) => {
  // A failed cached asset must be fetched again, not reused indefinitely.
  await video.replaceAsync({ uri: source, useCaching: false });
});
