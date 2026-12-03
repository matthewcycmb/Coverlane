import { useEffect, useRef } from "react";
import { useApp } from "./App";
import { Art, Button, Empty } from "./components";
import { Icon } from "./icons";
import { fmt, trackKey } from "./types";
import { playback, usePlayback } from "./player";
export function Seek() {
  const p = usePlayback();
  return (
    <div className="seek-row">
      <span>{fmt(p.time)}</span>
      <input
        aria-label="Playback position"
        type="range"
        min={0}
        max={p.duration || 1}
        step={0.1}
        value={Math.min(p.time, p.duration || 0)}
        disabled={!p.track}
        onChange={(e) => playback.seek(Number(e.target.value))}
        style={
          {
            "--progress": `${p.duration ? (p.time / p.duration) * 100 : 0}%`,
          } as React.CSSProperties
        }
      />
      <span>{fmt(p.duration)}</span>
    </div>
  );
}
export function Transport() {
  const p = usePlayback();
  return (
    <div className="transport">
      <Button
        icon="shuffle"
        label={p.shuffle ? "Disable shuffle" : "Enable shuffle"}
        active={p.shuffle}
        disabled={!p.track}
        className="icon-button"
        onClick={() => playback.shuffle()}
      />
      <Button
        icon="previous"
        label="Previous song"
        className="icon-button"
        disabled={!p.track}
        onClick={() => void playback.previous()}
      />
      <button
        className="transport-play"
        disabled={!p.track}
        aria-label={p.playing || p.loading ? "Pause" : "Play"}
        onClick={() => playback.toggle()}
      >
        {p.loading ? (
          <span className="loading-dots">
            <i />
            <i />
            <i />
          </span>
        ) : (
          <Icon name={p.playing ? "pause" : "play"} filled size={23} />
        )}
      </button>
      <Button
        icon="next"
        label="Next song"
        className="icon-button"
        disabled={!p.track}
        onClick={() => void playback.next()}
      />
      <Button
        icon="repeat"
        label={"Repeat: " + p.repeat}
        active={p.repeat !== "off"}
        className="icon-button repeat-button"
        disabled={!p.track}
        onClick={() => playback.repeat()}
      >
        {p.repeat === "one" && (
          <span className="repeat-one" aria-hidden="true">
            1
          </span>
        )}
      </Button>
    </div>
  );
}
export function PlayerBar({
  onExpand,
  onQueue,
}: {
  onExpand: () => void;
  onQueue: () => void;
}) {
  const { user, catalog, library, run, go, gate, offerSignup } = useApp(),
    p = usePlayback();
  if (!user && !p.track)
    return (
      <footer className="signup-banner">
        <div>
          <strong>Your next favorite is waiting.</strong>
          <span>
            Preview a song, then sign up for full songs and your own playlists.
          </span>
        </div>
        <button className="white-button" onClick={() => go("/signup")}>
          Sign up for free
        </button>
      </footer>
    );
  return (
    <footer className={`player-bar ${p.track ? "" : "idle"}`} aria-label="Music player">
      <div className="player-track">
        {p.track ? (
          <>
            <button
              className="current-art"
              onClick={onExpand}
              aria-label="Open now playing"
            >
              <Art file={p.track.artwork} catalog={catalog} priority />
            </button>
            <button className="current-title" onClick={onExpand}>
              <strong>{p.track.title}</strong>
              <span>{p.preview ? "Preview · " : ""}{p.track.artist}</span>
            </button>
            <Button
              icon={
                library.data.likes.includes(trackKey(p.track))
                  ? "check"
                  : "plus"
              }
              label="Save current song"
              active={library.data.likes.includes(trackKey(p.track))}
              className="icon-button"
              onClick={() => gate(() => void run(() => library.like(trackKey(p.track!))))}
            />
          </>
        ) : (
          <>
            <span className="idle-art">
              <Icon name="music" />
            </span>
            <span className="muted">Find something you love.</span>
          </>
        )}
      </div>
      <div className="player-middle">
        <Transport />
        <Seek />
      </div>
      <div className="player-extras">
        {p.preview && <button className="preview-signup text-link" onClick={offerSignup}>Sign up for full songs</button>}
        <Button
          icon="nowPlaying"
          label="Now playing view"
          className="icon-button"
          disabled={!p.track}
          onClick={onExpand}
        />
        <Button
          icon="queue"
          label="Queue"
          className="icon-button"
          onClick={onQueue}
        />
        <Button
          icon={p.muted || p.volume === 0 ? "mute" : "volume"}
          label={p.muted ? "Unmute" : "Mute"}
          className="icon-button"
          onClick={() => playback.mute()}
        />
        <input
          aria-label="Volume"
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={p.muted ? 0 : p.volume}
          onChange={(e) => playback.setVolume(Number(e.target.value))}
          style={
            {
              "--progress": `${p.muted ? 0 : p.volume * 100}%`,
            } as React.CSSProperties
          }
        />
      </div>
      <div className="mobile-transport">
        <button
          aria-label={p.playing || p.loading ? "Pause" : "Play"}
          disabled={!p.track}
          onClick={() => playback.toggle()}
        >
          {p.loading ? <span className="loading-dots" aria-hidden="true"><i /><i /><i /></span> : <Icon name={p.playing ? "pause" : "play"} filled size={26} />}
        </button>
        <Button
          icon="next"
          label="Next song"
          disabled={!p.track}
          onClick={() => void playback.next()}
        />
      </div>
      {p.error && (
        <div className="playback-error" role="alert">
          {p.error}
        </div>
      )}
    </footer>
  );
}
export function NowPlaying({
  mode,
  onClose,
}: {
  mode: "now" | "queue";
  onClose: () => void;
}) {
  const p = usePlayback(),
    { catalog, creators, play, go, library, run, dialog, gate, offerSignup } = useApp();
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = video.current;
    if (!v) return;
    v.muted = true;
    v.volume = 0;
    if (p.playing) {
      if (v.paused) void v.play().catch(() => {});
    } else v.pause();
    if (v.readyState >= 2 && Math.abs(v.currentTime - p.time) > 0.5)
      v.currentTime = p.time;
  }, [p.playing, p.time, p.video]);
  const artist = creators.find((c) => c.username === p.track?.username);
  return (
    <>
      <div className="panel-heading">
        <strong>{mode === "queue" ? "Queue" : "Now playing"}</strong>
        <Button
          icon="close"
          label="Close now playing"
          className="icon-button"
          onClick={onClose}
        />
      </div>
      {!p.track ? (
        <Empty
          title="Your queue is empty"
          description="Choose a song to start listening."
        />
      ) : mode === "queue" ? (
        <div className="queue-list">
          <p>Now playing</p>
          <div className="queue-current">
            <Art catalog={catalog} file={p.track.artwork} />
            <strong>{p.track.title}</strong>
          </div>
          <h3>Up next</h3>
          {playback
            .upNext()
            .slice(0, 60)
            .map((t, i) => (
              <div key={trackKey(t) + "-" + i}>
                <button onClick={() => play(t, p.queue)}>
                  <Art catalog={catalog} file={t.artwork} />
                  <span>
                    <strong>{t.title}</strong>
                    <small>{t.artist}</small>
                  </span>
                </button>
                <Button
                  icon="close"
                  label={"Remove " + t.title + " from queue"}
                  onClick={() => playback.remove(p.queue.indexOf(t))}
                />
              </div>
            ))}
          {!playback.upNext().length && (
            <p className="muted">You’re all caught up.</p>
          )}
        </div>
      ) : (
        <div className="now-content">
          <div className="now-cover">
            <Art file={p.track.artwork} catalog={catalog} priority />
            {p.video && (
              <video
                ref={video}
                src={p.video}
                muted
                playsInline
                preload="metadata"
                poster={undefined}
                onLoadedData={(e) => {
                  const v = e.currentTarget;
                  v.currentTime = playback.state.time;
                  if (playback.state.playing) void v.play().catch(() => {});
                }}
              />
            )}
          </div>
          <div className="now-title">
            <div>
              <h2>{p.track.title}</h2>
              <button
                className="artist-link"
                onClick={() => {
                  go("/artist/" + p.track!.username + "/");
                  onClose();
                }}
              >
                {p.track.artist}
              </button>
            </div>
            <Button
              icon={
                library.data.likes.includes(trackKey(p.track))
                  ? "check"
                  : "plus"
              }
              label="Save current song to playlist"
              className="icon-button"
              active={library.data.likes.includes(trackKey(p.track))}
              onClick={() => gate(() => dialog({ kind: "save", track: p.track! }))}
            />
          </div>
          <div className="expanded-transport">
            <Seek />
            <Transport />
          </div>
          {p.preview && <div className="preview-offer"><p>Enjoy a 30-second preview.</p><button className="primary" onClick={offerSignup}>Sign up for full songs</button></div>}
          <div className="now-actions">
            <Button
              icon="share"
              label="Copy song link"
              onClick={() =>
                void run(
                  () =>
                    navigator.clipboard.writeText(
                      location.origin +
                        "/artist/" +
                        p.track!.username +
                        "/?track=" +
                        p.track!.id,
                    ),
                  "Song link copied",
                )
              }
            />
            <Button
              icon="more"
              label="Song options"
              onClick={() => dialog({ kind: "options", track: p.track! })}
            />
          </div>
          {artist && (
            <article className="artist-summary">
              <div className="artist-summary-image">
                <Art catalog={catalog} file={artist.banner || artist.avatar} />
                <h3>About the artist</h3>
              </div>
              <div>
                <div className="section-heading">
                  <h3>{artist.name}</h3>
                  <button
                    className="outline"
                    onClick={() =>
                      gate(() => void run(() => library.follow(artist.username)))
                    }
                  >
                    {library.data.follows.includes(artist.username)
                      ? "Following"
                      : "Follow"}
                  </button>
                </div>
                <p>
                  {artist.monthlyListeners.toLocaleString()} monthly listeners
                </p>
                <p className="bio">{artist.biography}</p>
                <button
                  className="text-link"
                  onClick={() => {
                    go("/artist/" + artist.username + "/");
                    onClose();
                  }}
                >
                  View profile
                </button>
              </div>
            </article>
          )}
          {p.error && (
            <p className="form-error" role="alert">
              {p.error}
            </p>
          )}
        </div>
      )}
    </>
  );
}
