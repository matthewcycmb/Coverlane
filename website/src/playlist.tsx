import { useRef, useState, type CSSProperties } from "react";
import { AppLink, Footer, Tracks, useApp } from "./App";
import { Art, Button, Empty, Modal } from "./components";
import { Icon } from "./icons";
import { playback, usePlayback } from "./player";
import { trackKey, type Track } from "./types";
import { comparePopularity } from "../lib/engagement.mjs";
import { playlistDuration, playlistTone } from "../lib/playlist-presentation.mjs";

// Choose a shuffle opener only when the listener presses Play.
function shuffleOpener(tracks: Track[]) {
  return tracks[Math.floor(Math.random() * tracks.length)];
}

export function MobileCreatorPlaylist({ username, playlistId, bestOf = false }: {
  username: string;
  playlistId?: string | null;
  bestOf?: boolean;
}) {
  const { creators, publicPlaylists, catalog, play, go, gate, library, run } = useApp();
  const current = usePlayback();
  const [sort, setSort] = useState(playlistId ? "custom" : "likes");
  const [query, setQuery] = useState("");
  const [finding, setFinding] = useState(false);
  const [options, setOptions] = useState(false);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [shuffled, setShuffled] = useState(false);
  const findButton = useRef<HTMLButtonElement>(null);
  const creator = creators.find(c => c.username === username);
  const curated = creator?.creatorPlaylists.find(p => p.id === playlistId);
  const collection = publicPlaylists.find(p => p.username === username);
  if (!creator || (playlistId && !curated) || (bestOf && !collection))
    return <Empty title="This playlist is no longer available." />;

  const name = curated?.name || (bestOf ? collection!.name : creator.playlistName || `${creator.name}'s playlist`);
  const songs = curated ? curated.trackIds.flatMap(id => creator.tracks.find(t => t.id === id) || [])
    : bestOf ? collection!.tracks : creator.tracks;
  const tracks = songs.filter(t => t.title.toLowerCase().includes(query.trim().toLowerCase()));
  if (sort !== "custom") tracks.sort((a, b) => sort === "title" ? a.title.localeCompare(b.title)
    : sort === "recent" ? (b.publishedAt || "").localeCompare(a.publishedAt || "") : comparePopularity(a, b));
  const selectedTracks = tracks.filter(t => selected.has(trackKey(t)));
  const queue = selecting ? selectedTracks : tracks;
  const context = `creator:${username}:${playlistId || (bestOf ? "best-of" : "all")}`;
  const queueContext = selecting ? `${context}:selection:${queue.map(trackKey).join(",")}` : context;
  const active = current.context === queueContext;
  const shuffle = active ? current.shuffle : shuffled;
  const following = library.data.follows.includes(username);
  const art = curated?.cover || (!bestOf && !curated ? creator.playlistCover : null) || songs[0]?.artwork || creator.avatar;
  const playlistPath = bestOf ? `/playlist/artist/${username}` : `/artist/${username}/${playlistId ? `?playlist=${encodeURIComponent(playlistId)}` : "?view=songs"}`;
  const toggleSelection = (key: string) => setSelected(previous => {
    const next = new Set(previous);
    if (next.has(key)) next.delete(key); else next.add(key);
    return next;
  });
  const start = (track: Track) => {
    if (!queue.length) return;
    play(track, queue, queueContext);
    if (playback.state.shuffle !== shuffle) playback.shuffle();
  };
  const handleStart = () => {
    const next = active ? current.track : shuffle ? shuffleOpener(queue) : queue[0];
    if (next) start(next);
  };
  return <div className="artist-page is-playlist mobile-creator-playlist" style={{ "--playlist-tone": playlistTone(songs[0]?.color) } as CSSProperties}>
    <header className="artist-hero creator-playlist-hero">
      <div className="playlist-back-row"><Button icon="back" label="Go back" className="profile-round" onClick={() => history.length > 1 ? history.back() : go(`/artist/${username}/`)} /></div>
      <Art className="creator-playlist-cover" file={art} catalog={catalog} priority />
      <h1>{name}</h1>
      {curated?.description && <p className="creator-playlist-meta">{curated.description}</p>}
      <AppLink className="playlist-creator" href={`/artist/${username}/`} aria-label={`View artist ${creator.name}`}><Art file={creator.avatar} catalog={catalog} /><strong>@{username}</strong></AppLink>
      <p className="creator-playlist-meta"><Icon name="music" size={16} />{songs.length} tracks · {playlistDuration(songs.reduce((n, t) => n + t.duration, 0))}</p>
      <div className="creator-playlist-actions">
        <Art className="playlist-mini-cover" file={art} catalog={catalog} />
        <button className={`profile-round playlist-follow${following ? " active" : ""}`} aria-label={following ? "Following" : "Follow"} aria-pressed={following} onClick={() => gate(() => void run(() => library.follow(username)))}><Icon name={following ? "check" : "plus"} size={23} /></button>
        <Button icon="more" label="Playlist options" className="profile-round" onClick={() => setOptions(true)} />
        <button className={`profile-round playlist-shuffle${shuffle ? " active" : ""}`} aria-label="Shuffle playlist" aria-pressed={shuffle} disabled={!queue.length} onClick={() => { setShuffled(!shuffle); if (active) playback.shuffle(); }}><Icon name="shuffle" size={24} /></button>
        <button className="primary play-circle" aria-label={`${active && current.playing ? "Pause" : "Play"} ${name}`} disabled={!queue.length} onClick={handleStart}><Icon name={active && current.playing ? "pause" : "play"} filled size={24} /></button>
      </div>
    </header>
    <div className="artist-body">
      <div className="creator-playlist-tools">
        <button ref={findButton} className="playlist-chip" aria-expanded={finding} aria-controls="playlist-search" onClick={() => { setFinding(!finding); if (finding) setQuery(""); }}><Icon name="search" size={18} />Find</button>
        <label className="playlist-chip playlist-sort"><Icon name="sort" size={18} /><select aria-label="Sort songs" value={sort} onChange={e => setSort(e.target.value)}>
          {curated && <option value="custom">Custom order</option>}
          <option value="likes">{username === "_bloodydrums_" ? "Most viewed" : "Most liked"}</option>
          <option value="title">Title</option><option value="recent">Recently added</option>
        </select></label>
        <button className="playlist-chip" aria-pressed={selecting} onClick={() => { setSelecting(!selecting); setSelected(new Set()); }}><Icon name={selecting ? "close" : "list"} size={18} />{selecting ? "Done" : "Select"}</button>
      </div>
      {finding && <div className="creator-playlist-search" id="playlist-search"><input autoFocus aria-label="Find a song in this playlist" placeholder="Find in playlist" value={query} onChange={e => setQuery(e.target.value)} /><Button icon="close" label="Close playlist search" onClick={() => { setFinding(false); setQuery(""); findButton.current?.focus(); }} /></div>}
      {selecting && <button className="primary playlist-selection-play" disabled={!selectedTracks.length} onClick={handleStart}><Icon name={active && current.playing ? "pause" : "play"} filled size={18} />{active && current.playing ? "Pause" : "Play"} {selectedTracks.length} selected {selectedTracks.length === 1 ? "track" : "tracks"}</button>}
      {tracks.length ? <Tracks items={tracks} queue={tracks} context={context} onPlay={t => start(t)} fullCounts selection={selecting ? { keys: selected, toggle: toggleSelection } : undefined} /> : <Empty title="No songs found" description="Try a different song name." />}
      <Footer />
    </div>
    {options && <Modal title="Playlist options" onClose={() => setOptions(false)} className="track-menu">
      <h2>{name}</h2>
      <button onClick={() => { setOptions(false); go(`/artist/${username}/`); }}><Icon name="user" />View artist</button>
      <button onClick={() => void run(async () => { await navigator.clipboard.writeText(location.origin + playlistPath); setOptions(false); }, "Link copied")}><Icon name="share" />Share playlist</button>
    </Modal>}
  </div>;
}
