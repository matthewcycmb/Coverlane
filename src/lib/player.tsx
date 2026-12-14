import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { setAudioModeAsync, useAudioPlaylist, useAudioPlaylistStatus, type AudioPlaylist, type AudioPlaylistStatus, type AudioSource } from 'expo-audio';
import { api, mediaUrl } from './api';
import type { Playlist, Track } from './types';
import { usePreferences } from './preferences';
import { useLibrary } from './library';
import { useCollections } from './collections';
import { audioKey, orderFromSelection, upcomingOrder } from './queue';
import { currentTrack } from './catalog';
import { PlaybackRecovery } from './playbackRecovery';
import { nativePreparedAudio } from './preparedPlayback';
import * as Crypto from 'expo-crypto';
import { useTaste } from './taste';
import { ListeningTracker } from './listening-tracker';

type PlayerContextType = {
  track?: Track;
  artist?: Playlist;
  context?: Playlist;
  shuffled: boolean;
  toggleShuffle: (playlist?: Playlist) => void;
  isShuffled: (playlist: Playlist) => boolean;
  queue: Track[];
  status: AudioPlaylistStatus;
  playbackRequested: boolean;
  prepareAudio: (username: string) => void;
  error: string | null;
  play: (artist: Playlist, index?: number, shuffle?: boolean) => void;
  toggle: () => void;
  next: () => void;
  previous: () => void;
  seek: (seconds: number) => void;
  toggleRepeat: () => void;
  select: (index: number) => void;
};

const PlayerContext = createContext<PlayerContextType | null>(null);

type ResponsivePlaylist = AudioPlaylist & {
  playWhenReady?: boolean;
  retry?: (index: number) => void;
  setPreparedSources?: (manifest: string) => void;
  replaceSources?: (sources: AudioSource[], index: number) => void;
  replaceUpcoming?: (sources: AudioSource[]) => void;
};
type ResponsiveStatus = AudioPlaylistStatus & { playWhenReady?: boolean; playbackError?: string; sourceUri?: string };

export function PlayerProvider({ children }: { children: ReactNode }) {
  const player: ResponsivePlaylist = useAudioPlaylist({ updateInterval: 250 });
  const status: ResponsiveStatus = useAudioPlaylistStatus(player);
  const intent = useRef<boolean | null>(null);
  const [pendingIntent, setPendingIntent] = useState<boolean | null>(null);
  const nativeIntent = status.playWhenReady ?? status.playing;
  const playbackRequested = pendingIntent ?? nativeIntent;
  useEffect(() => {
    if (intent.current !== null && nativeIntent === intent.current) {
      intent.current = null;
      // Native acknowledgement replaces the optimistic button state.
      setPendingIntent(null);
    }
  }, [nativeIntent, status]);
  const [context, setContext] = useState<Playlist>();
  const [shuffleModes, setShuffleModes] = useState<Record<string, boolean>>({ 'discovery:mix': false });
  const [pendingIndex, setPendingIndex] = useState<number | null>(null);
  const shuffled = context ? shuffleModes[context.username] === true : false;
  const { library } = useLibrary();
  useEffect(() => { player.setPreparedSources?.(nativePreparedAudio(library.playback, mediaUrl)); }, [player, library.playback]);
  const preparing = useRef(new Map<string, number>());
  const prepareAudio = useCallback((username: string) => {
    if (!player.setPreparedSources || !/^[\w.]{1,30}$/.test(username)) return;
    if ((preparing.current.get(username) || 0) > Date.now()) return;
    preparing.current.set(username, Date.now() + 60000);
    // Background preparation must never sit between a button press and Play.
    void api.prepareAudio(username).then(manifest => {
      player.setPreparedSources?.(nativePreparedAudio(manifest, mediaUrl));
      preparing.current.set(username, manifest.expiresAt - 30000);
    }).catch(() => { preparing.current.delete(username); });
  }, [player]);
  const { listenerId } = useCollections();
  const [queue, setQueue] = useState<Track[]>([]);
  const [error, setError] = useState<string | null>(null);
  const recovery = useRef<PlaybackRecovery | null>(null);
  useEffect(() => {
    const worker = new PlaybackRecovery({
    waiting: () => { intent.current = true; setPendingIntent(true); },
    retry: (index, position) => {
      setError(null);
      // Recreate the failed/stalled item, obtaining a fresh authorized media
      // redirect, while preserving the logical queue and selected song.
      if (player.retry) player.retry(index); else player.skipTo(index);
      player.play();
      if (position > 0) void player.seekTo(position).catch(() => {});
    },
    failed: () => {
      player.pause(); intent.current = false; setPendingIntent(false);
      setError('This song could not reconnect. Check your connection, then tap play to retry.');
    },
    });
    recovery.current = worker;
    return () => { worker.stop(); recovery.current = null; };
  }, [player]);
  const nativeTrack = queue[status.currentIndex];
  const nativeSourceMatches = !!nativeTrack && (!status.sourceUri || status.sourceUri === mediaUrl(nativeTrack.audio));
  // A selection is acknowledged when native owns that item, not when its bytes
  // finish loading. Next/automatic advancement can happen before a loaded event.
  // The live index distinguishes real advancement from a late old status event.
  const selectionAcknowledged = pendingIndex !== null && nativeSourceMatches &&
    (status.currentIndex === pendingIndex || status.currentIndex === player.currentIndex);
  const selectedIndex = selectionAcknowledged ? status.currentIndex : pendingIndex ?? status.currentIndex;
  const queuedTrack = queue[selectedIndex];
  const track = useMemo(() => queuedTrack ? currentTrack(library.playlists, queuedTrack, context?.username) : undefined, [library.playlists, queuedTrack, context?.username]);
  const sourceConfirmed = selectedIndex === status.currentIndex && nativeSourceMatches;
  useEffect(() => {
    if (selectionAcknowledged) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPendingIndex(null);
    }
  }, [selectionAcknowledged]);
  // Never pair a newly selected video with the previous song's clock/playing
  // state while native status delivery catches up with a fast tap.
  const visibleStatus = sourceConfirmed ? status : { ...status, currentIndex: selectedIndex, currentTime: 0, duration: track?.duration || 0, playing: false, isLoaded: false, isBuffering: true, didJustFinish: false };
  const artist = library.playlists.find(p => p.username === (track?.creatorUsername || context?.username)) || context;
  const { recordPlay } = usePreferences();
  const { record } = useTaste();
  const listening = useMemo(() => new ListeningTracker(record, Crypto.randomUUID), [record]);
  useEffect(() => () => listening.finish('stop'), [listening]);
  useEffect(() => {
    // Observe the confirmed native item, never the optimistic pending row.
    if (!sourceConfirmed || pendingIndex !== null || !artist || !track) return;
    listening.sample({ key: { username: track.creatorUsername || artist.username, trackId: track.id }, position: status.currentTime, duration: status.duration || track.duration, playing: status.playing, loaded: status.isLoaded, buffering: status.isBuffering, muted: status.muted || status.volume === 0, finished: status.didJustFinish, context: context?.username || '' });
  }, [status, sourceConfirmed, pendingIndex, track, artist, context?.username, listening]);
  const lastRecorded = useRef('');
  const countedListeners = useRef(new Set<string>());
  const artistUsername = artist?.username;
  const trackId = track?.id;
  useEffect(() => {
    if (!sourceConfirmed || !artistUsername || !trackId || !status.playing || !status.isLoaded || artistUsername.includes(':')) return;
    const key = `${artistUsername}:${new Date().toISOString().slice(0, 10)}`;
    if (countedListeners.current.has(key)) return;
    const timer = setTimeout(() => {
      void api.listen(artistUsername, trackId, listenerId).then(() => countedListeners.current.add(key)).catch(() => {});
    }, 5000);
    return () => clearTimeout(timer);
  }, [sourceConfirmed, artistUsername, trackId, listenerId, status.playing, status.isLoaded]);

  useEffect(() => {
    if (!sourceConfirmed || !track || !artist || !status.playing || !status.isLoaded) return;
    const key = `${artist.username}:${track.id}`;
    if (lastRecorded.current !== key) { lastRecorded.current = key; recordPlay(artist, track); }
  }, [sourceConfirmed, track, artist, status.playing, status.isLoaded, recordPlay]);

  useEffect(() => {
    setAudioModeAsync({ playsInSilentMode: true, shouldPlayInBackground: true, interruptionMode: 'doNotMix' }).catch(() => setError('Background playback could not be enabled on this device.'));
  }, []);

  useEffect(() => {
    if (!track || !artist) return;
    player.setActiveForLockScreen(true, { title: track.title, artist: artist.name, albumTitle: `@${artist.username} · Coverlane`, artworkUrl: mediaUrl(track.artwork) }, { showNextTrack: true, showPreviousTrack: true, showSeekForward: false, showSeekBackward: false });
  }, [track, artist, player]);

  const playingKey = track ? audioKey(track) : '';
  useEffect(() => {
    if (!playingKey) return;
    recovery.current?.observe({ key: playingKey, index: selectedIndex, loaded: sourceConfirmed && status.isLoaded, playing: sourceConfirmed && status.playing, buffering: !sourceConfirmed || status.isBuffering, failed: sourceConfirmed && !!status.playbackError, position: sourceConfirmed ? status.currentTime : 0, nativeRequested: sourceConfirmed ? status.playWhenReady : true, finished: sourceConfirmed && status.didJustFinish });
  }, [sourceConfirmed, playingKey, selectedIndex, status.isLoaded, status.playing, status.isBuffering, status.playbackError, status.currentTime, status.playWhenReady, status.didJustFinish]);

  function setIntent(value: boolean) { recovery.current?.request(value); intent.current = value; setPendingIntent(value); }

  function attempt(action: () => void) {
    try { setError(null); action(); }
    catch { setIntent(false); setError('Playback could not start. Check your connection and try again.'); }
  }

  function play(playlist: Playlist, index = 0, shuffle?: boolean) {
    if (!playlist.tracks.length || index < 0 || index >= playlist.tracks.length) return;
    const originals = playlist.tracks.map(t => ({ ...t, creatorUsername: t.creatorUsername || playlist.username }));
    const requested = originals[index];
    if (!track || audioKey(requested) !== audioKey(track)) listening.select();
    const mode = shuffle ?? shuffleModes[playlist.username] === true;
    const queuedIndex = queue.findIndex(t => audioKey(t) === audioKey(requested));
    const keys = new Set(queue.map(audioKey));
    const sameQueue = context?.username === playlist.username && queuedIndex >= 0 && queue.length === originals.length && mode === shuffled && originals.every((t, i) => mode ? keys.has(audioKey(t)) : audioKey({ ...context.tracks[i], creatorUsername: context.tracks[i].creatorUsername || playlist.username }) === audioKey(t));
    if (sameQueue) {
      setIntent(true);
      attempt(() => {
        if (player.currentIndex !== queuedIndex) { setPendingIndex(queuedIndex); player.skipTo(queuedIndex); }
        // A song row means play, never toggle. The dedicated pause button owns pausing.
        player.play();
      });
      return;
    }
    const ordered = orderFromSelection(originals, index, mode);
    setContext(playlist); setQueue(ordered.tracks); setPendingIndex(ordered.index);
    setShuffleModes(modes => ({ ...modes, [playlist.username]: mode }));
    setIntent(true);
    attempt(() => {
      const sources = ordered.tracks.map(item => ({ uri: mediaUrl(item.audio)! }));
      if (player.replaceSources) player.replaceSources(sources, ordered.index);
      else {
        player.pause(); player.clear();
        for (const source of sources) player.add(source);
        if (ordered.index !== player.currentIndex) player.skipTo(ordered.index);
      }
      player.loop = playlist.username === 'discovery:mix' ? 'all' : 'none';
      player.play();
    });
  }

  function toggle() {
    const shouldPlay = !(intent.current ?? player.playWhenReady ?? player.playing);
    setIntent(shouldPlay);
    attempt(() => {
      if (!shouldPlay) player.pause();
      else {
        if (status.duration && status.currentTime >= status.duration - 0.15) void player.seekTo(0);
        player.play();
      }
    });
  }

  function toggleShuffle(playlist = context) {
    if (!playlist) return;
    const nextMode = shuffleModes[playlist.username] !== true;
    setShuffleModes(modes => ({ ...modes, [playlist.username]: nextMode }));
    if (!track || !context || context.username !== playlist.username) return;
    const index = player.currentIndex;
    const originals = context.tracks.map(t => ({ ...t, creatorUsername: t.creatorUsername || context.username }));
    const reordered = upcomingOrder(queue, index, originals, nextMode);
    attempt(() => {
      // Editing only future AVPlayerItems preserves the current item, its time and play/pause state.
      const upcoming = reordered.slice(index + 1).map(item => ({ uri: mediaUrl(item.audio)! }));
      if (player.replaceUpcoming) player.replaceUpcoming(upcoming);
      else {
        for (let i = queue.length - 1; i > index; i--) player.remove(i);
        for (const source of upcoming) player.add(source);
      }
      setQueue(reordered);
    });
  }

  function step(direction: 'next' | 'previous') {
    if (!queue.length) return;
    attempt(() => {
      recovery.current?.request(playbackRequested);
      if (direction === 'previous' && visibleStatus.currentTime > 3) { listening.seek(); void player.seekTo(0); return; }
      const before = player.currentIndex;
      if (direction === 'next' && before >= queue.length - 1) {
        // Manual Next cycles the queue independently of automatic Repeat.
        // A completed queue starts again; an intentionally paused one stays paused.
        const resume = playbackRequested || visibleStatus.didJustFinish;
        listening.select(); setPendingIndex(0);
        if (resume) setIntent(true);
        const originalOrder = !shuffled && context?.tracks.map(t => ({ ...t, creatorUsername: t.creatorUsername || context.username }));
        if (originalOrder && (originalOrder.length !== queue.length || originalOrder.some((t, i) => audioKey(t) !== audioKey(queue[i])))) {
          // Unshuffling keeps the played prefix intact. Restore the playlist's
          // original order when starting the next cycle, including its first row.
          setQueue(originalOrder);
          const sources = originalOrder.map(t => ({ uri: mediaUrl(t.audio)! }));
          if (player.replaceSources) player.replaceSources(sources, 0);
          else { player.pause(); player.clear(); for (const source of sources) player.add(source); }
        } else player.skipTo(0);
        if (queue.length === 1) void player.seekTo(0);
        if (resume) player.play();
        return;
      }
      player[direction]();
      const after = player.currentIndex;
      if (after !== before) { listening.select(); setPendingIndex(after); }
    });
  }

  return <PlayerContext.Provider value={{ track, artist, context, shuffled, toggleShuffle, isShuffled: playlist => shuffleModes[playlist.username] === true, queue, status: visibleStatus, playbackRequested, prepareAudio, error, play, toggle,
    next: () => step('next'), previous: () => step('previous'),
    seek: seconds => { listening.seek(); void player.seekTo(Math.max(0, seconds)).catch(() => setError('Could not seek in this track.')); },
    toggleRepeat: () => attempt(() => { player.loop = context?.username === 'discovery:mix' ? 'all' : status.loop === 'none' ? 'all' : status.loop === 'all' ? 'single' : 'none'; }),
    select: index => attempt(() => { if (index !== status.currentIndex) listening.select(); setIntent(true); setPendingIndex(index); player.skipTo(index); player.play(); }),
  }}>{children}</PlayerContext.Provider>;
}

export function usePlayer() {
  const context = useContext(PlayerContext);
  if (!context) throw new Error('PlayerProvider is missing.');
  return context;
}
