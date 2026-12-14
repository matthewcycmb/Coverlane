import { useState } from "react";
import { AppLink, Footer, Tracks, useApp } from "./App";
import { Art, Button, Empty } from "./components";
import { Icon } from "./icons";
import { playback, usePlayback } from "./player";
import { comparePopularity } from "../lib/engagement.mjs";
import { compact, type Creator } from "./types";
import { AppHandoff } from './app-handoff';

function ArtistShuffle({ artist }: { artist: Creator }) {
  const { play } = useApp();
  const current = usePlayback();
  const active = current.shuffle && current.context === `artist:${artist.username}`;
  const shuffle = () => {
    if (active) { playback.shuffle(); return; }
    if (!artist.tracks.length) return;
    const choices = artist.tracks.filter(t => t.id !== current.track?.id || t.username !== current.track?.username);
    const track = choices[Math.floor(Math.random() * choices.length)] || artist.tracks[0];
    if (!playback.state.shuffle) playback.shuffle();
    play(track, artist.tracks, `artist:${artist.username}`);
  };
  return <Button icon="shuffle" label={active ? `Turn off shuffle for ${artist.name}` : `Shuffle and play ${artist.name}`} className="profile-round" disabled={!artist.tracks.length} active={active} onClick={shuffle} />;
}

export function ArtistProfile({ username }: { username: string }) {
  const { creators, catalog, library, gate, run, go, dialog } = useApp();
  const [tab, setTab] = useState("Music");
  const [searchOpen, setSearchOpen] = useState(false);
  const [filter, setFilter] = useState("");
  const [sort, setSort] = useState("likes");
  const artist = creators.find(p => p.username === username);
  if (!artist) return <Empty title="This creator is no longer available." />;

  const playlistUrl = `/artist/${username}/?view=songs`;
  const following = library.data.follows.includes(username);
  const songs = [...artist.tracks].filter(t => t.title.toLowerCase().includes(filter.toLowerCase())).sort((a, b) =>
    sort === "title" ? a.title.localeCompare(b.title) : sort === "recent" ? (b.publishedAt || "").localeCompare(a.publishedAt || "") : comparePopularity(a, b));
  const visible = searchOpen ? songs : artist.tracks.slice(0, 10);

  return <div className="artist-page artist-profile">
    <header className="artist-hero native-artist-hero">
      <div className="profile-banner">
        <Art className="profile-banner-image" catalog={catalog} file={artist.banner || artist.tracks[0]?.artwork || artist.avatar} priority />
        <div className="profile-banner-controls">
          <Button icon="back" label="Go back" className="profile-round" onClick={() => history.length > 1 ? history.back() : go("/")} /><AppHandoff route={location.pathname + location.search} />
          <button className="button profile-round" aria-label="Search this creator" aria-expanded={searchOpen} aria-controls="artist-search" onClick={() => { setTab("Music"); setSearchOpen(value => !value); }}><Icon name="search" /></button>
        </div>
      </div>
      <div className="profile-identity">
        <Art className="artist-avatar" catalog={catalog} file={artist.avatar} priority />
        <button className="profile-follow" aria-pressed={following} onClick={() => gate(() => void run(() => library.follow(username)))}>{following ? "Following" : "Follow"}</button>
        <h1>{artist.name}</h1>
        <p className="profile-handle">@{username}</p>
        {artist.biography && <p className="profile-bio">{artist.biography}</p>}
        <dl className={`profile-stats ${artist.tiktokFollowers !== undefined ? "with-tiktok" : ""}`} aria-label="Artist statistics">
          <div><dt>Tracks</dt><dd>{artist.tracks.length.toLocaleString()}</dd></div>
          <div><dt>IG followers</dt><dd>{artist.followers || "—"}</dd></div>
          {artist.tiktokFollowers !== undefined && <div><dt>TikTok followers</dt><dd>{compact(artist.tiktokFollowers)}</dd></div>}
          <div><dt>Monthly listeners</dt><dd>{artist.monthlyListeners.toLocaleString()}</dd></div>
        </dl>
        <div className="profile-actions">
          <AppLink className="primary artist-open-playlist" href={playlistUrl}><Icon name="play" size={21} />Open playlist</AppLink>
          <ArtistShuffle artist={artist} />
          <Button icon="more" label="Profile options" className="profile-round" onClick={() => dialog({ kind: "artist", creator: artist })} />
        </div>
      </div>
    </header>
    <div className="artist-body profile-body">
      <nav className="artist-tabs" aria-label="Artist sections">
        {["Music", "Playlists", "About"].map(value => <button key={value} aria-pressed={tab === value} className={tab === value ? "selected" : ""} onClick={() => setTab(value)}>{value}</button>)}
      </nav>
      {tab === "Music" && <>
        {searchOpen && <div className="artist-controls profile-search" id="artist-search">
          <input aria-label="Find a song in this playlist" placeholder="Search this artist" value={filter} onChange={e => setFilter(e.target.value)} autoFocus />
          <select aria-label="Sort songs" value={sort} onChange={e => setSort(e.target.value)}>
            <option value="likes">{username === "_bloodydrums_" ? "Most viewed" : "Most liked"}</option><option value="title">Title</option><option value="recent">Recently added</option>
          </select>
          <Button icon="close" label="Close artist search" className="icon-button" onClick={() => { setSearchOpen(false); setFilter(""); }} />
        </div>}
        <h2>{searchOpen ? "Songs" : "Popular"}</h2>
        {visible.length ? <Tracks items={visible} queue={searchOpen ? songs : artist.tracks} context={`artist:${username}`} showArtist={false} showEngagement /> : <Empty title="No songs found" description="Try a different song name." />}
        <AppLink className="outline artist-see-all" href={playlistUrl}>See all {artist.tracks.length} songs</AppLink>
      </>}
      {tab === "Playlists" && <div className="profile-playlists">
        <AppLink className="playlist-card profile-playlist-row" href={playlistUrl}><Art catalog={catalog} file={artist.playlistCover || artist.tracks[0]?.artwork || artist.avatar} /><span><strong>{artist.playlistName || `${artist.name}'s playlist`}</strong><small>{artist.tracks.length} tracks</small></span><Icon name="chevron" /></AppLink>
        {artist.creatorPlaylists.map(list => <AppLink key={list.id} className="playlist-card profile-playlist-row" href={`/artist/${username}/?playlist=${encodeURIComponent(list.id)}`}><Art catalog={catalog} file={list.cover || artist.tracks.find(t => t.id === list.trackIds[0])?.artwork} /><span><strong>{list.name}</strong><small>{list.trackIds.length} tracks</small></span><Icon name="chevron" /></AppLink>)}
      </div>}
      {tab === "About" && <section className="about-artist profile-about"><h2>About {artist.name}</h2><p className="bio">{artist.biography || `Music by @${username}.`}</p><p>Monthly listeners count unique listeners who played this creator’s music on Coverlane in the last 30 days, including guest previews. Instagram follower counts are updated when this creator is imported.</p><a className="outline" href={`https://www.instagram.com/${username}/`} target="_blank" rel="noreferrer">View on Instagram <Icon name="arrow" size={16} /></a></section>}
      <Footer />
    </div>
  </div>;
}
