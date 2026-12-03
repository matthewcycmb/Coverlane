import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { AppLink, Footer, Tracks, useApp } from "./App";
import { Art, Button, Empty, HeartArt } from "./components";
import { Icon } from "./icons";
import { supabase } from "./client";
import { boot, fmt, trackKey, type Track } from "./types";
import { playback, usePlayback } from "./player";
import { homeFeed, type HomeMix, type HomePreferences } from "./home-feed";

let seed: number | undefined;
function homeSession() {
  if (seed !== undefined) return seed;
  seed = 1;
  try {
    seed = (Number(localStorage.getItem("coverlane.home-session.v1")) || 0) % 2_000_000_000 + 1;
    localStorage.setItem("coverlane.home-session.v1", String(seed));
  } catch {}
  return seed;
}
type PersonalData = { preferences: HomePreferences; ranked: string[] };
const requests = new Map<string, Promise<PersonalData>>();
async function personalData(uid: string, session: number): Promise<PersonalData> {
  const [onboarding, taste, auth] = await Promise.all([
    supabase.from("cl_onboarding").select("artists,sounds").eq("user_id", uid).maybeSingle(),
    supabase.from("cl_taste").select("hidden").eq("user_id", uid).maybeSingle(),
    supabase.auth.getSession(),
  ]);
  const preferences = { ...onboarding.data, ...taste.data } as HomePreferences;
  let ranked: string[] = [];
  if (auth.data.session?.user.id === uid) {
    try {
      const locale = new Intl.Locale(navigator.language);
      const response = await fetch(`${boot.config.supabaseUrl}/functions/v1/recommendations`, {
        method: "POST", signal: AbortSignal.timeout(8000),
        headers: { apikey: boot.config.supabaseKey, Authorization: `Bearer ${auth.data.session.access_token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ surface: "home", session, deviceMarket: { region: locale.region, language: locale.language } }),
      });
      if (response.ok) {
        const result = await response.json();
        if (Array.isArray(result.songs)) ranked = result.songs.map((s: { username: string; trackId: string }) => `${s.username}/${s.trackId}`);
      }
    } catch { /* Public discovery remains immediately available. */ }
  }
  return { preferences, ranked };
}
function useHomeFeed(mixId?: string) {
  const { creators, user, library } = useApp();
  const [session] = useState(homeSession);
  const [data, setData] = useState<{ uid: string; value: PersonalData } | null>(null);
  useEffect(() => {
    if (!user) return;
    let live = true;
    const uid = user.id, key = `${uid}:${session}`;
    // Let the initial page paint before fetching account-specific ranking.
    const timer = setTimeout(() => {
      let work = requests.get(key);
      if (!work) { work = personalData(uid, session); requests.clear(); requests.set(key, work); }
      void work.then(value => { if (live) setData({ uid, value }); }).catch(() => {});
    }, 250);
    return () => { live = false; clearTimeout(timer); };
  }, [user, session]);
  const personal = data?.uid === user?.id ? data?.value : undefined;
  return useMemo(() => {
    const preferences = { ...personal?.preferences };
    // A mix URL remains useful on reload, before account preferences arrive.
    if (mixId?.startsWith("artist:")) preferences.artists = [mixId.slice(7)];
    if (mixId?.startsWith("style:")) preferences.sounds = [mixId.slice(6)];
    return homeFeed(creators, preferences, library.data.likes, library.data.follows, session, personal?.ranked);
  }, [creators, personal, library.data.likes, library.data.follows, session, mixId]);
}

function MixShelf({ title, mixes }: { title: string; mixes: HomeMix[] }) {
  const { catalog } = useApp();
  if (!mixes.length) return null;
  return <section className="home-shelf" aria-label={title}>
    <h2>{title}</h2>
    <div className="home-mix-shelf">
      {mixes.map(mix => <AppLink key={mix.key} href={`/mix/${encodeURIComponent(mix.key)}`} className="home-mix-card" aria-label={`Open ${mix.name}`}>
        <span className="home-mix-art"><Art file={mix.artwork} catalog={catalog} /><strong>{mix.name}</strong></span>
        <span className="home-mix-description">{mix.description}</span>
      </AppLink>)}
    </div>
  </section>;
}

function RandomSongCard({ tracks }: { tracks: Track[] }) {
  const { catalog, user, library, play, gate, run, openPlayer } = useApp();
  const p = usePlayback();
  const [offset, setOffset] = useState(0);
  const [shuffle, setShuffle] = useState(false);
  const active = p.context === "discovery:mix";
  const track = active ? p.track : tracks[offset % Math.max(1, tracks.length)];
  useEffect(() => {
    if (!user || !track) return;
    void playback.prepare(track);
    const next = tracks[(offset + 1) % Math.max(1, tracks.length)];
    if (next) void playback.prepare(next);
  }, [user, track, tracks, offset]);
  if (!track) return null;
  const start = () => {
    if (user && playback.state.shuffle !== shuffle) playback.shuffle();
    play(track, tracks, "discovery:mix");
  };
  const skip = (direction: number) => {
    if (active) { if (direction > 0) void playback.next(); else void playback.previous(); }
    else setOffset(value => (value + direction + tracks.length) % Math.max(1, tracks.length));
  };
  const saved = library.data.likes.includes(trackKey(track));
  const duration = active ? p.duration || track.duration : track.duration;
  const time = active ? p.time : 0;
  return <section className="random-song-card" aria-label="Random song">
    <div className="random-card-heading"><span>A new favorite is next</span><Button className="icon-button" icon={saved ? "check" : "plus"} label={saved ? "Remove random song from liked songs" : "Save random song"} active={saved} onClick={() => gate(() => { void run(() => library.like(trackKey(track))); })} /></div>
    <button className="random-cover" aria-label="Open random song" onClick={() => active ? openPlayer() : start()}><Art file={track.artwork} catalog={catalog} priority /></button>
    <div className="random-card-metadata"><h1>{track.title}</h1><AppLink href={`/artist/${track.username}/`}>{track.artist}</AppLink></div>
    <div className="random-seek"><input type="range" aria-label="Random song position" min={0} max={duration || 1} step={0.1} value={Math.min(time, duration)} disabled={!active} onChange={e => playback.seek(Number(e.target.value))} style={{ "--progress": `${duration ? time / duration * 100 : 0}%` } as CSSProperties} /><div><span>{fmt(time)}</span><span>-{fmt(Math.max(0, duration - time))}</span></div></div>
    <div className="random-card-controls">
      <Button className="icon-button" icon="shuffle" label={`Shuffle random songs ${active ? p.shuffle ? "on" : "off" : shuffle ? "on" : "off"}`} active={active ? p.shuffle : shuffle} onClick={() => { if (active) { playback.shuffle(); setShuffle(playback.state.shuffle); } else setShuffle(value => !value); }} />
      <Button className="icon-button random-round" icon="previous" label="Previous random song" onClick={() => skip(-1)} />
      <button className="random-play" aria-label={active && (p.playing || p.loading) ? "Pause random song" : "Play random song"} onClick={() => active ? playback.toggle() : start()}>{active && p.loading ? <span className="loading-dots"><i /><i /><i /></span> : <Icon name={active && p.playing ? "pause" : "play"} filled size={28} />}</button>
      <Button className="icon-button random-round" icon="next" label="Next random song" onClick={() => skip(1)} />
      <Button className="icon-button" icon="expand" label="Expand random song" onClick={() => { if (!active) start(); if (user) openPlayer(); }} />
    </div>
  </section>;
}

export function NativeHome() {
  const { user, catalog, library, byKey, gate, dialog } = useApp();
  const feed = useHomeFeed();
  const view = new URLSearchParams(location.search).get("view");
  const filter = view === "covers" ? "Covers" : view === "mixes" ? "Your mixes" : "All";
  const shortcuts = [{ id: "liked", name: "Liked Songs", track_ids: library.data.likes }, ...library.data.playlists].slice(0, 4);
  return <div className="page native-home-page">
    <div className="native-home-heading">
      <AppLink className="home-profile" href={user ? "/profile" : "/login"} aria-label="Your profile">{library.data.profile?.display_name?.slice(0, 1).toUpperCase() || <Icon name="user" />}</AppLink>
      <nav className="native-home-filters" aria-label="Browse Home">{["All", "Covers", "Your mixes"].map(label => <AppLink key={label} className={filter === label ? "selected" : ""} href={label === "All" ? "/" : `/?view=${label === "Covers" ? "covers" : "mixes"}`}>{label}</AppLink>)}</nav>
      <Button icon="plus" className="icon-button home-create" label="Create from Home" onClick={() => gate(() => dialog({ kind: "create" }))} />
    </div>
    {filter === "All" && <>
      {user && <div className="home-shortcuts">{shortcuts.map(playlist => <AppLink key={playlist.id} href={`/playlist/${playlist.id}`} aria-label={`Open personal playlist ${playlist.name}`}>{playlist.id === "liked" ? <HeartArt /> : <Art file={byKey.get(playlist.track_ids[0])?.artwork} catalog={catalog} />}<strong>{playlist.name}</strong></AppLink>)}</div>}
      <RandomSongCard tracks={feed.discovery} />
    </>}
    {filter !== "Covers" && <MixShelf title="To get you started" mixes={feed.mixes} />}
    {filter !== "Your mixes" && <MixShelf title="Your favorite covers" mixes={feed.covers} />}
    {filter === "Covers" && !feed.covers.length && <Empty title="Find your next cover." description="Explore songs and save your favorites to shape your recommendations."><AppLink className="primary" href="/search">Search covers</AppLink></Empty>}
    {filter === "All" && <section className="home-shelf"><div className="home-leaderboard-heading"><h2>Popular artists</h2><AppLink href="/leaderboard">Leaderboard →</AppLink></div><div className="home-artist-grid">{feed.artists.map(artist => <AppLink key={artist.username} href={`/artist/${artist.username}/`} aria-label={`Discover artist ${artist.username}`}><Art file={artist.avatar} catalog={catalog} /><strong>{artist.name}</strong></AppLink>)}</div></section>}
    <Footer />
  </div>;
}

export function PersonalMixView({ id }: { id: string }) {
  const feed = useHomeFeed(id);
  const { catalog, play, go } = useApp();
  const current = usePlayback();
  const mix = [...feed.mixes, ...feed.covers].find(m => m.key === id);
  if (!mix) return <Empty title="This mix is not available." description="Choose a mix from Home."><AppLink href="/" className="primary">Explore Home</AppLink></Empty>;
  const context = `mix:${mix.key}`;
  const active = current.context === context;
  return <div className="playlist-page mix-detail"><div className="playlist-hero">
    <div className="playlist-back-row"><Button icon="back" label="Go back" className="profile-round" onClick={() => history.length > 1 ? history.back() : go("/")} /></div>
    <span className="home-mix-art"><Art file={mix.artwork} catalog={catalog} priority /><strong>{mix.name}</strong></span>
    <div className="mix-heading"><p>MADE FOR YOU</p><h1>{mix.name}</h1><p className="mix-description">{mix.description}</p><span>{mix.tracks.length} songs</span></div>
  </div><div className="artist-body"><div className="artist-actions"><button className="primary play-circle mix-play" disabled={!mix.tracks.length} aria-label={`${active && current.playing ? "Pause" : "Play"} ${mix.name}`} onClick={() => play(active && current.track ? current.track : mix.tracks[0], mix.tracks, context)}><Icon name={active && current.playing ? "pause" : "play"} filled size={22} /><span>{active && current.playing ? "Pause mix" : "Play mix"}</span></button></div><Tracks items={mix.tracks} queue={mix.tracks} context={context} /></div></div>;
}
