import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
  type ComponentProps,
} from "react";
import type { User } from "@supabase/supabase-js";
import { supabase, webRequest, errorText } from "./client";
import {
  boot,
  compact,
  fmt,
  trackKey,
  type Catalog,
  type Creator,
  type Track,
  type Playlist,
  type Profile,
} from "./types";
import { Icon } from "./icons";
import { Art, Button, Empty, HeartArt, Modal } from "./components";
import { MobilePlayer } from "./mobile-player";
import { Auth } from "./auth";
import { authNavigationPath, authReturnPath, clearAuthIntent, isAuthPath, readAuthIntent, rememberAuthIntent, type PendingPlayback } from "./auth-intent";
import { useLibrary, type Library } from "./library";
import { playback, usePlayback } from "./player";
import { PlayerBar, NowPlaying } from "./transport";
import { artistPlaylists, type ArtistPlaylist } from "./discovery";
import { usePageMetadata } from "./metadata";
import { HOME_INTRO } from "../lib/page-meta.mjs";
import { comparePopularity, engagementCount, usesViews } from "../lib/engagement.mjs";
import { loadCatalog, catalogCoversRoute, isDiscoveryRoute, routeCreator } from "./catalog";
import { recordListener, useMonthlyListeners } from "./listeners";
import { NativeHome, PersonalMixView } from "./home";
import { ArtistProfile } from "./artist";
import { AppHandoff } from "./app-handoff";
import { MobileCreatorPlaylist } from "./playlist";
import { CreatorStudio, CreatorEntry } from "./creator-studio";
import { Leaderboard } from "./leaderboard";
import { analyticsAuthCompleted, analyticsIdentity, analyticsNavigate, analyticsPage, track } from "./analytics";
import { LegalAcceptance, termsVersion } from './legal-acceptance';

type Dialog =
  | { kind: "gate"; track?: Track; queue?: Track[]; context?: string | null; preview?: boolean }
  | { kind: "create"; track?: Track }
  | { kind: "rename"; playlist: Playlist }
  | { kind: "delete"; playlist: Playlist }
  | { kind: "save"; track: Track }
  | { kind: "options"; track: Track; playlist?: Playlist }
  | { kind: "profile" }
  | { kind: "artist"; creator: Creator }
  | { kind: "deleteAccount" };
type Context = {
  catalog: Catalog;
  creators: Creator[];
  tracks: Track[];
  byKey: Map<string, Track>;
  recommendations: Track[];
  publicPlaylists: ArtistPlaylist[];
  user: User | null;
  library: Library;
  go: (path: string) => void;
  play: (t: Track, queue?: Track[], context?: string | null) => void;
  openPlayer: () => void;
  gate: (action: () => void) => void;
  offerSignup: () => void;
  dialog: (d: Dialog | null) => void;
  notify: (s: string) => void;
  run: (work: () => Promise<unknown>, success?: string) => Promise<void>;
  busy: boolean;
  refreshCatalog: () => Promise<void>;
};
const C = createContext<Context>(null!);
export const useApp = () => useContext(C);
export function AppLink({ href, onClick, ...props }: ComponentProps<"a"> & { href: string }) {
  const { go } = useApp();
  return <a {...props} href={href} onClick={(event) => {
    onClick?.(event);
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || props.target === "_blank" || props.download !== undefined) return;
    event.preventDefault();
    go(href);
  }} />;
}
const path = () => location.pathname + location.search;
// Phones scroll the document so Safari can collapse its browser chrome.
// Desktop keeps the original independently scrolling content pane.
const pageScroller = (pane: HTMLElement | null) => window.matchMedia("(max-width: 650px)").matches
  ? document.scrollingElement : pane;
const catalogCacheKey = "coverlane-public-catalog-v1";
function initialCatalog(): Catalog {
  if (boot.catalog) return boot.catalog;
  try {
    const cached = JSON.parse(
      sessionStorage.getItem(catalogCacheKey) || "null",
    );
    if (
      cached?.savedAt > Date.now() - 300000 &&
      Array.isArray(cached?.catalog?.playlists)
    )
      return cached.catalog;
  } catch {}
  return { playlists: [] };
}
export default function App() {
  const [mobile, setMobile] = useState(() => window.matchMedia("(max-width: 650px)").matches);
  useEffect(() => {
    const query = window.matchMedia("(max-width: 650px)");
    const update = () => setMobile(query.matches);
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  const [route, setRoute] = useState(path),
    [catalog, setCatalog] = useState<Catalog>(initialCatalog),
    [catalogError, setCatalogError] = useState(boot.error || ""),
    [user, setUser] = useState<User | null>(null),
    [authReady, setAuthReady] = useState(false),
    [needsTerms, setNeedsTerms] = useState(false),
    [dialog, setDialog] = useState<Dialog | null>(null),
    [toast, setToast] = useState(""),
    [busy, setBusy] = useState(false),
    [panel, setPanel] = useState<"now" | "queue" | null>(null),
    [mobilePlayer, setMobilePlayer] = useState(false),
    [search, setSearch] = useState(
      new URLSearchParams(location.search).get("q") || "",
    );
  const library = useLibrary(user);
  const listenerCounts = useMonthlyListeners(route);
  usePageMetadata(catalog, route);
  useEffect(() => { analyticsPage(route); }, [route]);
  useEffect(() => { if (dialog?.kind === "gate") track("signup_prompt_viewed", { reason: dialog.preview ? "preview" : "account_action" }); }, [dialog]);
  useEffect(() => {
    if (catalog.playlists.length && !catalog.scope && !catalog.view) {
      try {
        sessionStorage.setItem(
          catalogCacheKey,
          JSON.stringify({ savedAt: Date.now(), catalog }),
        );
      } catch {}
    }
  }, [catalog]);
  const pane = useRef<HTMLElement>(null);
  const restoreScroll = useRef<{ route: string; top: number } | null>(null);
  const workCounter = useRef(0);
  const go = useCallback((to: string, options: { replace?: boolean; scrollTop?: number; playback?: PendingPlayback } = {}) => {
    const fromAuth = isAuthPath(path());
    if (isAuthPath(to)) {
      const current = playback.state;
      const selected = options.playback || (current.preview && current.track ? {
        key: trackKey(current.track), queue: current.queue.map(trackKey), context: current.context,
      } : undefined);
      const pending = fromAuth ? readAuthIntent() : rememberAuthIntent(path(), pageScroller(pane.current)?.scrollTop || 0, selected);
      if (current.preview) playback.pause();
      to = authNavigationPath(to, pending);
    } else if (fromAuth) {
      clearAuthIntent(readAuthIntent());
    }
    if (path() !== to) {
      analyticsNavigate(to);
      if (options.replace || (fromAuth && isAuthPath(to))) history.replaceState({}, "", to);
      else history.pushState({}, "", to);
    }
    restoreScroll.current = options.scrollTop === undefined ? null : { route: to, top: options.scrollTop };
    setRoute(to);
    if (to.startsWith("/search"))
      setSearch(new URL(to, location.origin).searchParams.get("q") || "");
    setDialog(null);
    setMobilePlayer(false);
    pageScroller(pane.current)?.scrollTo({ top: 0, behavior: "instant" });
  }, []);
  useLayoutEffect(() => {
    const saved = restoreScroll.current;
    if (saved?.route !== route || !pane.current || !catalog.playlists.length) return;
    pageScroller(pane.current)?.scrollTo({ top: saved.top, behavior: "instant" });
    restoreScroll.current = null;
  }, [route, catalog.playlists.length]);
  useEffect(() => {
    const back = () => {
      analyticsNavigate(path());
      setRoute(path());
      setSearch(new URLSearchParams(location.search).get("q") || "");
      setDialog(null);
      setMobilePlayer(false);
    };
    window.addEventListener("popstate", back);
    return () => window.removeEventListener("popstate", back);
  }, []);
  useEffect(() => {
    let live = true;
    supabase.auth.getSession().then(({ data, error }) => {
      if (!live) return;
      playback.setPreview(!data.session);
      setUser(data.session?.user || null);
      analyticsIdentity(data.session?.user.id || null);
      setAuthReady(true);
      if (error) setToast(error.message);
    });
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      playback.setPreview(!session);
      setUser(session?.user || null);
      analyticsIdentity(session?.user.id || null);
      setAuthReady(true);
      if (event === "SIGNED_OUT") {
        playback.reset();
        setPanel(null);
        setMobilePlayer(false);
      }
      if (event === "PASSWORD_RECOVERY") {
        const recovery = authNavigationPath("/recover");
        analyticsNavigate(recovery);
        history.replaceState({}, "", recovery);
        setRoute(recovery);
      }
    });
    return () => {
      live = false;
      subscription.unsubscribe();
    };
  }, []);
  const needsFullCatalog = !catalogCoversRoute(catalog, route);
  const refreshScope = needsFullCatalog ? routeCreator(route) : catalog.scope;
  const refreshView = !refreshScope && ((catalog.view === 'home' && !needsFullCatalog) || isDiscoveryRoute(route) && (catalog.scope || !catalog.playlists.length)) ? 'home' : undefined;
  const catalogRequest = useRef(0);
  const catalogLoaded = useRef(!!boot.catalog);
  const refresh = useCallback(async () => {
    const request = ++catalogRequest.current;
    try {
      const fresh = await loadCatalog(refreshScope, refreshView);
      if (request !== catalogRequest.current) return;
      catalogLoaded.current = true;
      // A slow profile refresh must not replace a full catalog loaded meanwhile.
      setCatalog(current => !current.scope && !current.view && current.playlists.length && fresh.scope ? current : fresh);
      setCatalogError("");
    } catch (e) {
      if (request === catalogRequest.current) setCatalogError(errorText(e));
    }
  }, [refreshScope, refreshView]);
  useEffect(() => {
    if (!catalogLoaded.current || needsFullCatalog) void Promise.resolve().then(refresh);
  }, [needsFullCatalog, refresh]);
  useEffect(() => {
    const visibility = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    window.addEventListener("focus", visibility);
    const timer = setInterval(visibility, 120000);
    return () => {
      window.removeEventListener("focus", visibility);
      clearInterval(timer);
    };
  }, [refresh]);
  const creators = useMemo(
    () =>
      catalog.playlists.map((p) => ({
        ...p,
        monthlyListeners: listenerCounts[p.username]?.monthlyListeners ?? p.monthlyListeners,
        tracks: p.tracks
          .map((t) => ({ ...t, username: p.username, artist: p.name }))
          .sort(comparePopularity),
      })),
    [catalog, listenerCounts],
  );
  const tracks = useMemo(() => creators.flatMap((p) => p.tracks), [creators]);
  const byKey = useMemo(
    () => new Map(tracks.map((t) => [trackKey(t), t])),
    [tracks],
  );
  const recommendations = useMemo(() => {
    const lists = creators.map((p) => p.tracks.slice(0, 15));
    return Array.from({ length: 15 }, (_, i) =>
      lists.flatMap((l) => (l[i] ? [l[i]] : [])),
    ).flat();
  }, [creators]);
  const publicPlaylists = useMemo(() => artistPlaylists(creators), [creators]);
  useEffect(() => {
    const current = playback.state.track;
    // A discovery sample or a different creator cannot prove a playing song was
    // removed. Only a complete read covering that song may stop playback.
    if (current && !catalog.view && (!catalog.scope || catalog.scope === current.username) && (catalog.playlists.length || catalog.scope) && !byKey.has(trackKey(current)))
      playback.reset();
  }, [byKey, catalog.playlists.length, catalog.scope, catalog.view]);
  useEffect(() => {
    const theme = library.data.profile?.theme || "dark";
    const media = matchMedia("(prefers-color-scheme: light)");
    const apply = () =>
      (document.documentElement.dataset.theme =
        theme === "system" ? (media.matches ? "light" : "dark") : theme);
    apply();
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [library.data.profile?.theme]);
  useEffect(() => {
    playback.onStarted = (t, receipt) => {
      if (user) void library.remember(trackKey(t));
      void recordListener(t, receipt);
    };
    return () => { playback.onStarted = undefined; };
  }, [user, library]);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 5000);
    return () => clearTimeout(timer);
  }, [toast]);
  function play(t: Track, queue: Track[] = recommendations, context: string | null = null) {
    playback.setPreview(!user);
    if (
      playback.state.track &&
      trackKey(playback.state.track) === trackKey(t) &&
      playback.state.context === context
    ) {
      playback.toggle();
      return;
    }
    if (user && route.startsWith("/search") && search.trim())
      void library.search(search).catch(() => {});
    void playback.start(t, queue, context);
  }
  const gate = (action: () => void) => {
    if (user) action();
    else setDialog({ kind: "gate" });
  };
  const offerSignup = () => {
    const { track, queue, context } = playback.state;
    setDialog({ kind: "gate", track: track || undefined, queue, context, preview: true });
  };
  useEffect(() => {
    playback.onPreviewEnded = user ? undefined : (track) => {
      setMobilePlayer(false);
      setDialog({ kind: "gate", track, queue: playback.state.queue, context: playback.state.context, preview: true });
    };
    return () => { playback.onPreviewEnded = undefined; };
  }, [user]);
  async function run(work: () => Promise<unknown>, success?: string) {
    ++workCounter.current;
    setBusy(true);
    try {
      await work();
      if (success) setToast(success);
    } catch (e) {
      setToast(errorText(e));
    } finally {
      if (!--workCounter.current) setBusy(false);
    }
  }
  const finishingAuth = useRef(false);
  const handledTrackLink = useRef(false);
  const authDone = useCallback(async () => {
    if (finishingAuth.current) return;
    finishingAuth.current = true;
    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (!session) return;
      if (session.user.user_metadata?.terms_version !== termsVersion) { setNeedsTerms(true); return; }
      setNeedsTerms(false);
      playback.setPreview(false);
      setUser(session.user);
      analyticsIdentity(session.user.id);
      analyticsAuthCompleted();
      const pending = readAuthIntent();
      const destination = authReturnPath(pending);
      // Restore the page before requesting media. A catalog/stream failure must
      // not send an authenticated listener away from the creator they opened.
      if (pending?.key) handledTrackLink.current = true;
      clearAuthIntent(pending);
      go(destination, { replace: true, scrollTop: pending?.scrollTop || 0 });
      let available = byKey;
      if (pending?.key && !available.size) {
        const response = await fetch("/api/catalog");
        if (!response.ok)
          throw new Error(
            "Your account is ready. The catalog could not load; please retry.",
          );
        const fresh: Catalog = await response.json();
        setCatalog(fresh);
        available = new Map(
          fresh.playlists.flatMap((p) =>
            p.tracks.map((t) => {
              const track = { ...t, username: p.username, artist: p.name };
              return [trackKey(track), track] as const;
            }),
          ),
        );
      }
      if (pending?.key) {
        const t = available.get(pending.key);
        if (t)
          await playback.start(
            t,
            pending.queue?.length
              ? pending.queue.flatMap(k => available.has(k) ? [available.get(k)!] : [])
              : [...available.values()].filter(track => track.username === t.username),
            pending.context || null,
            { autoplay: false },
          );
      }
    } catch (error) {
      setToast(errorText(error));
    } finally {
      finishingAuth.current = false;
    }
  }, [byKey, go]);
  useEffect(() => {
    if (!authReady || !user || !route.startsWith("/auth/callback")) return;
    void Promise.resolve().then(() => {
      if (new URLSearchParams(location.search).get("next") === "recover")
        go("/recover");
      else void authDone();
    });
  }, [authReady, user, route, go, authDone]); // URL callback is a one-time route.
  useEffect(() => {
    if (!authReady || !tracks.length || handledTrackLink.current) return;
    const params = new URLSearchParams(location.search);
    const id = params.get("track");
    if (id) {
      const username = location.pathname.match(/^\/artist\/([^/]+)/)?.[1];
      const t = tracks.find(
        (t) => t.id === id && (!username || t.username === username),
      );
      if (t) {
        handledTrackLink.current = true;
        void Promise.resolve().then(() => {
          playback.setPreview(!user);
          void playback.start(t, creators.find((p) => p.username === t.username)?.tracks);
        });
      }
    }
  }, [authReady, tracks, creators, user]);
  const value: Context = {
    catalog,
    creators,
    tracks,
    byKey,
    recommendations,
    publicPlaylists,
    user,
    library,
    go,
    play,
    openPlayer: () => {
      setPanel("now");
      if (window.innerWidth < 900) setMobilePlayer(true);
    },
    gate,
    offerSignup,
    dialog: setDialog,
    notify: setToast,
    run,
    busy,
    refreshCatalog: refresh,
  };
  const url = new URL(route, location.origin),
    section = url.pathname.split("/").filter(Boolean),
    authMode = ["login", "signup", "reset", "recover"].includes(section[0])
      ? section[0]
      : null;
  const searchForm = (
    <form
      className="global-search"
      role="search"
      onSubmit={(e) => {
        e.preventDefault();
        go("/search?q=" + encodeURIComponent(search));
        if (user) void run(() => library.search(search));
      }}
    >
      <Icon name="search" />
      <input
        aria-label="Search songs and creators"
        placeholder="What do you want to play?"
        value={search}
        onFocus={() => {
          if (section[0] !== "search")
            go(
              "/search" +
                (search ? "?q=" + encodeURIComponent(search) : ""),
            );
        }}
        onChange={(e) => {
          setSearch(e.target.value);
          history.replaceState(
            {},
            "",
            "/search?q=" + encodeURIComponent(e.target.value),
          );
          setRoute(path());
        }}
      />
      {search && (
        <Button
          icon="close"
          label="Clear search"
          className="icon-button"
          onClick={() => {
            setSearch("");
            go("/search");
          }}
        />
      )}
      <span className="search-shortcut" aria-hidden="true">
        ⌘ K
      </span>
    </form>
  );
  let content: ReactNode;
  if (mobile && section[0] === "artist" && !url.searchParams.has("playlist") && url.searchParams.get("view") !== "songs")
    content = <ArtistProfile key={section[1]} username={section[1]} />;
  else if (mobile && section[0] === "artist")
    content = <MobileCreatorPlaylist key={`${section[1]}:${url.searchParams.get("playlist") || "all"}`} username={section[1]} playlistId={url.searchParams.get("playlist")} />;
  else if (section[0] === "artist")
    content = (
      <Artist
        key={`${section[1]}:${url.searchParams.get("playlist") || ""}:${url.searchParams.get("view") || ""}`}
        username={section[1]}
        playlistId={url.searchParams.get("playlist")}
        fullPlaylist={url.searchParams.get("view") === "songs"}
      />
    );
  else if (section[0] === "shared") content = <SharedPlaylistView key={section[1]} token={section[1]} />;
  else if (section[0] === "search") content = <Search query={search} field={mobile ? searchForm : null} />;
  else if (section[0] === "library") content = <LibraryView />;
  else if (section[0] === "leaderboard") content = <Leaderboard />;
  else if (section[0] === "mix") content = <PersonalMixView id={decodeURIComponent(section[1] || "")} />;
  else if (section[0] === "playlist" && section[1] === "artist")
    content = mobile ? <MobileCreatorPlaylist key={`best:${section[2]}`} username={section[2]} bestOf /> : <ArtistPlaylistView key={section[2]} username={section[2]} />;
  else if (section[0] === "playlist")
    content = <PlaylistView id={section[1]} />;
  else if (section[0] === "creator") content = <CreatorStudio key={`${user?.id}:${section[1] || ""}`} username={section[1] === "access" ? undefined : section[1]} accessPage={section[1] === "access"} />;
  else if (section[0] === "profile") content = <ListenerProfile />;
  else if (section[0] === "settings") content = <Settings />;
  else content = <Home />;
  return (
    <C.Provider value={value}>
      {needsTerms && user ? <LegalAcceptance key={user.id} onDone={() => void authDone()} /> : authMode ? (
        <Auth
          key={authMode}
          mode={authMode}
          onNavigate={go}
          onDone={() => void authDone()}
        />
      ) : (
        <>
          <a className="skip-link" href="#main">
            Skip to content
          </a>
          <div className={`web-app ${panel ? "with-panel" : ""} ${!section[0] && !["music", "artists", "playlists"].includes(url.searchParams.get("view") || "") ? "native-home" : ""} ${mobile && section[0] === "artist" && !url.searchParams.has("playlist") && url.searchParams.get("view") !== "songs" ? "artist-profile-layout" : ""}`}>
            <header className="topbar">
              <AppLink
                className="brand"
                href="/"
                aria-label="Coverlane home"
              >
                <img src="/assets/coverlane-mark-v2.png" alt="" />
                <span>
                  Coverlane<span className="brand-dot">.</span>
                </span>
              </AppLink>
              <Button
                icon="home"
                label="Home"
                onClick={() => go("/")}
                className="home-button icon-button"
                active={!section[0]}
              />
              {!mobile && searchForm}
              <nav className="account-nav">
                <AppHandoff key={route} route={route} />
                {user ? (
                  <>
                    <button
                      className="text-link"
                      onClick={() => go("/profile")}
                    >
                      {library.data.profile?.display_name || "Your profile"}
                    </button>
                    <Button
                      icon="user"
                      label="Your profile"
                      className="profile-button icon-button"
                      onClick={() => go("/profile")}
                    />
                  </>
                ) : (
                  <>
                    <button
                      className="signup-header"
                      onClick={() => go("/signup")}
                    >
                      Sign up
                    </button>
                    <button
                      className="white-button"
                      onClick={() => go("/login")}
                    >
                      Log in
                    </button>
                  </>
                )}
              </nav>
            </header>
            <aside className="sidebar">
              <div className="library-heading">
                <button onClick={() => go("/library")}>
                  <Icon name="library" />
                  Your Library
                </button>
                <Button
                  icon="plus"
                  label="Create playlist"
                  className="icon-button"
                  onClick={() => gate(() => setDialog({ kind: "create" }))}
                />
              </div>
              <div className="sidebar-scroll">
                {user ? (
                  <LibraryItems compact />
                ) : (
                  <>
                    <div className="guest-library">
                      <h3>Create your first playlist</h3>
                      <p>The songs you love, together.</p>
                      <button
                        className="white-button"
                        onClick={() => setDialog({ kind: "gate" })}
                      >
                        Create playlist
                      </button>
                    </div>
                    <div className="guest-library">
                      <h3>Find your next favorite</h3>
                      <p>Discover the creators behind the covers.</p>
                      <button
                        className="outline"
                        onClick={() => go("/?view=artists")}
                      >
                        Explore creators
                      </button>
                    </div>
                  </>
                )}
              </div>
              <Footer />
            </aside>
            <main id="main" ref={pane} className="main-pane" tabIndex={-1}>
              {catalogError && (
                <div role="alert" className="catalog-error">
                  {catalogError}
                  <button onClick={() => void refresh()}>Retry</button>
                </div>
              )}
              {(needsFullCatalog || (!creators.length && !catalog.scope &&
              !catalogError &&
              !["profile", "settings", "library"].includes(section[0]))) ? (catalogError ? null : (
                <div className="skeleton-grid" role="status" aria-label="Loading music">
                  {Array.from({ length: 12 }, (_, i) => (
                    <div key={i} />
                  ))}
                </div>
              )) : (
                content
              )}
            </main>
            {panel && (
              <aside className="now-panel">
                <NowPlaying mode={panel} onClose={() => setPanel(null)} />
              </aside>
            )}
            <div className="bottom-dock">
            <PlayerBar
              onExpand={() => {
                if (innerWidth < 900) setMobilePlayer(true);
                else setPanel((p) => (p === "now" ? null : "now"));
              }}
              onQueue={() => {
                if (innerWidth < 900) {
                  setPanel("queue");
                  setMobilePlayer(true);
                } else setPanel((p) => (p === "queue" ? null : "queue"));
              }}
            />
            <nav className="mobile-nav">
              <Button
                icon="home"
                label="Home"
                active={!section[0]}
                onClick={() => go("/")}
              >
                Home
              </Button>
              <Button
                icon="search"
                label="Search"
                active={section[0] === "search"}
                onClick={() => go("/search")}
              >
                Search
              </Button>
              <Button
                icon="library"
                label="Your Library"
                active={section[0] === "library" || section[0] === "playlist"}
                onClick={() => go("/library")}
              >
                Library
              </Button>
              <Button
                icon="user"
                label="Profile"
                active={section[0] === "profile"}
                onClick={() => go("/profile")}
              >
                Profile
              </Button>
            </nav>
            </div>
          </div>
          {mobilePlayer && (
            <MobilePlayer onClose={() => { setMobilePlayer(false); setPanel(null); }}>
              <NowPlaying
                mode={panel === "queue" ? "queue" : "now"}
                onClose={() => {
                  setMobilePlayer(false);
                  setPanel(null);
                }}
              />
            </MobilePlayer>
          )}
        </>
      )}
      {dialog && (
        <Dialogs
          value={dialog}
          close={() => setDialog(null)}
          onAuth={(mode) => {
            go("/" + mode, {
              playback: dialog.kind === "gate" && dialog.track ? {
                  key: trackKey(dialog.track),
                  queue: (dialog.queue || [dialog.track]).map(trackKey),
                  context: dialog.context,
              } : undefined,
            });
          }}
        />
      )}
      {toast && (
        <div className="toast" role="status">
          <Icon name="check" />
          {toast}
          <Button
            icon="close"
            label="Dismiss message"
            onClick={() => setToast("")}
          />
        </div>
      )}
      <Keyboard
        onSearch={() => {
          go("/search");
          requestAnimationFrame(() =>
            document
              .querySelector<HTMLInputElement>(".global-search input")
              ?.focus(),
          );
        }}
      />
    </C.Provider>
  );
}
function Keyboard({ onSearch }: { onSearch: () => void }) {
  const { user } = useApp();
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        onSearch();
      }
      if (
        e.code === "Space" &&
        user &&
        !["INPUT", "TEXTAREA", "BUTTON", "SELECT"].includes(t.tagName) &&
        !t.closest("dialog") &&
        !t.isContentEditable
      ) {
        e.preventDefault();
        playback.toggle();
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [user, onSearch]);
  return null;
}
export function Footer() {
  return (
    <nav className="site-links" aria-label="Legal">
      <a href="/privacy/">Privacy</a>
      <a href="/cookies/">Cookies</a>
      <button type="button" className="privacy-settings-control" data-privacy-choices>Privacy choices</button>
      <a href="/terms/">Terms</a>
      <a href="/copyright/">Copyright</a>
      <a href="/support/">Support</a>
      <span>© {new Date().getFullYear()} Coverlane</span>
    </nav>
  );
}
function Section({
  title,
  children,
  more,
  primary = false,
}: {
  title: string;
  children: ReactNode;
  more?: string;
  primary?: boolean;
}) {
  const Heading = primary ? "h1" : "h2";
  return (
    <section className="music-section">
      <div className="section-heading">
        <Heading>{title}</Heading>
        {more && (
          <AppLink className="text-link" href={more}>
            Show all
          </AppLink>
        )}
      </div>
      {children}
    </section>
  );
}
function SongCards({
  tracks,
  queue = tracks,
}: {
  tracks: Track[];
  queue?: Track[];
}) {
  const { play, catalog } = useApp();
  return (
    <div className="song-grid">
      {tracks.map((t) => (
        <article className="song-card" key={trackKey(t)}>
          <button
            className="cover-button"
            onClick={() => play(t, queue)}
            aria-label={"Play " + t.title}
          >
            <Art
              file={t.artwork}
              catalog={catalog}
              priority={tracks.indexOf(t) < 4}
            />
            <span className="card-play">
              <Icon name="play" filled />
            </span>
          </button>
          <button className="song-card-title" onClick={() => play(t, queue)}>
            {t.title}
          </button>
          <AppLink
            className="artist-link"
            href={"/artist/" + t.username + "/"}
          >
            {t.artist}
          </AppLink>
        </article>
      ))}
    </div>
  );
}
function CreatorCards({ creators }: { creators: Creator[] }) {
  const { catalog } = useApp();
  return (
    <div className="creator-grid">
      {creators.map((p) => (
        <AppLink
          className="creator-card"
          key={p.username}
          href={"/artist/" + p.username + "/"}
        >
          <Art file={p.avatar} catalog={catalog} />
          <strong>{p.name}</strong>
          <span>Artist</span>
        </AppLink>
      ))}
    </div>
  );
}
function PlaylistArt({ tracks }: { tracks: Track[] }) {
  const { catalog } = useApp();
  return (
    <span className={`playlist-art ${tracks.length === 1 ? "single-cover" : ""}`}>
      {tracks.slice(0, 4).map((track) => (
        <Art key={trackKey(track)} file={track.artwork} catalog={catalog} />
      ))}
      <span className="playlist-art-label">Best of</span>
    </span>
  );
}
function PlaylistCards({ playlists }: { playlists: ArtistPlaylist[] }) {
  return (
    <div className="song-grid public-playlists">
      {playlists.map((playlist) => (
        <article className="song-card" key={playlist.username}>
          <AppLink
            className="cover-button"
            aria-label={"Open " + playlist.name}
            href={"/playlist/artist/" + playlist.username}
          >
            <PlaylistArt tracks={playlist.tracks} />
          </AppLink>
          <AppLink
            className="song-card-title"
            href={"/playlist/artist/" + playlist.username}
          >
            {playlist.name}
          </AppLink>
          <span className="playlist-card-meta">
            Playlist · {playlist.tracks.length} songs
          </span>
        </article>
      ))}
    </div>
  );
}
function Home() {
  const view = new URLSearchParams(location.search).get("view");
  return ["music", "artists", "playlists"].includes(view || "") ? <BrowseHome /> : <NativeHome />;
}
function BrowseHome() {
  const { creators, recommendations, publicPlaylists } = useApp();
  const requestedView = new URLSearchParams(location.search).get("view");
  const view = ["music", "artists", "playlists"].includes(requestedView || "") ? requestedView : null;
  return (
    <div className="page home-page">
      <nav className="filter-chips" aria-label="Browse music">
        <AppLink className={!view ? "selected" : ""} href="/">
          All
        </AppLink>
        <AppLink
          className={view === "music" ? "selected" : ""}
          href="/?view=music"
        >
          Music
        </AppLink>
        <AppLink
          className={view === "artists" ? "selected" : ""}
          href="/?view=artists"
        >
          Artists
        </AppLink>
        <AppLink
          className={view === "playlists" ? "selected" : ""}
          href="/?view=playlists"
        >
          Playlists
        </AppLink>
        <AppLink href="/leaderboard">Leaderboard</AppLink>
      </nav>
      {view !== "artists" && view !== "playlists" && (
        <Section
          title="Trending Songs"
          primary
          more={!view ? "/?view=music" : undefined}
        >
          <SongCards
            tracks={recommendations.slice(0, view ? 60 : 8)}
            queue={recommendations}
          />
        </Section>
      )}
      {(!view || view === "artists") && (
        <Section
          title="Popular Artists"
          primary={view === "artists"}
          more={!view ? "/?view=artists" : undefined}
        >
          <CreatorCards creators={view ? creators : creators.slice(0, 8)} />
        </Section>
      )}
      {view !== "artists" && (
        <Section
          title="Most loved playlists"
          primary={view === "playlists"}
          more={view !== "playlists" ? "/?view=playlists" : undefined}
        >
          <PlaylistCards
            playlists={
              view === "playlists" ? publicPlaylists : publicPlaylists.slice(0, 8)
            }
          />
        </Section>
      )}
      <section className="home-about">
        <h2>Music covers, all in one place</h2>
        <p>{HOME_INTRO}</p>
      </section>
      <Footer />
    </div>
  );
}
function ArtistPlaylistView({ username }: { username: string }) {
  const { publicPlaylists, play } = useApp();
  const [query, setQuery] = useState("");
  const playlist = publicPlaylists.find((p) => p.username === username);
  if (!playlist)
    return <Empty title="This playlist is no longer available." />;
  const filtered = playlist.tracks.filter((track) =>
    track.title.toLowerCase().includes(query.toLowerCase()),
  );
  return (
    <div className="playlist-page">
      <div className="playlist-hero">
        <PlaylistArt tracks={playlist.tracks} />
        <div>
          <p>PUBLIC PLAYLIST</p>
          <h1>{playlist.name}</h1>
          <p>The most loved songs, all in one place.</p>
          <span>
            Coverlane · {playlist.tracks.length} songs ·{" "}
            {Math.round(playlist.tracks.reduce((n, t) => n + t.duration, 0) / 60)}{" "}
            min
          </span>
        </div>
      </div>
      <div className="artist-body">
        <div className="artist-actions">
          <button
            className="primary play-circle"
            aria-label={"Play " + playlist.name}
            onClick={() => play(playlist.tracks[0], playlist.tracks)}
          >
            <Icon name="play" filled size={28} />
          </button>
          <AppLink
            className="outline"
            href={"/artist/" + username + "/"}
          >
            View artist
          </AppLink>
          <input
            className="playlist-filter"
            aria-label="Find in playlist"
            placeholder="Find in playlist"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        {filtered.length ? (
          <Tracks items={filtered} />
        ) : (
          <Empty
            title="No matching songs"
            description="Try a different song name."
          />
        )}
        <Footer />
      </div>
    </div>
  );
}
export function Tracks({
  items,
  playlist,
  showArtist = true,
  showEngagement = false,
  queue = items,
  context = null,
  selection,
  fullCounts = false,
  onPlay,
}: {
  items: Track[];
  playlist?: Playlist;
  showArtist?: boolean;
  showEngagement?: boolean;
  queue?: Track[];
  context?: string | null;
  selection?: { keys: Set<string>; toggle: (key: string) => void };
  fullCounts?: boolean;
  onPlay?: (track: Track) => void;
}) {
  const { play, dialog, gate, library, run, catalog } = useApp();
  const current = usePlayback();
  const [limit, setLimit] = useState(60);
  return (
    <>
      <div className="track-list" role="list" aria-label="Songs">
        <div className="track-table-head" aria-hidden="true">
          <span>#</span>
          <span>Title</span>
          <span>{items.some(usesViews) ? items.every(usesViews) ? "Views" : "Popularity" : "Likes"}</span>
          <span />
          <Icon name="clock" size={17} />
          <span />
        </div>
        {items.slice(0, limit).map((t, i) => {
          const active =
            current.track && trackKey(current.track) === trackKey(t);
          const liked = library.data.likes.includes(trackKey(t));
          return (
            <div
              role="listitem"
              className={`track-row ${active ? "is-playing" : ""}`}
              key={trackKey(t)}
            >
              <button
                className="track-main"
                onClick={() => selection ? selection.toggle(trackKey(t)) : onPlay ? onPlay(t) : play(t, queue, context)}
                role={selection ? "checkbox" : undefined}
                aria-checked={selection ? selection.keys.has(trackKey(t)) : undefined}
                aria-label={(selection ? "Select " : "Play ") + t.title}
              >
                <span className="track-number">
                  {active && current.playing ? (
                    <span className="equalizer">
                      <i />
                      <i />
                      <i />
                    </span>
                  ) : (
                    <>
                      <span>{i + 1}</span>
                      <Icon name="play" filled size={15} />
                    </>
                  )}
                </span>
                <Art catalog={catalog} file={t.artwork} />
                <span className="track-copy">
                  <strong>{t.title}</strong>
                  {showArtist && <span>{t.artist}</span>}
                  {showEngagement && <span>{engagementCount(t) < 0 ? "Popularity unavailable" : `${engagementCount(t).toLocaleString()} ${usesViews(t) ? "views" : "likes"}`}</span>}
                </span>
                <span className="track-likes" aria-label={`${engagementCount(t) < 0 ? 'Unknown' : engagementCount(t)} ${usesViews(t) ? 'views' : 'likes'}`}>{engagementCount(t) < 0 ? '—' : fullCounts ? engagementCount(t).toLocaleString() : compact(engagementCount(t))}</span>
                {selection && <span className={`track-selection${selection.keys.has(trackKey(t)) ? " selected" : ""}`} aria-hidden="true">{selection.keys.has(trackKey(t)) && <Icon name="check" size={16} />}</span>}
              </button>
              {!selection && <Button
                icon={liked ? "check" : "plus"}
                label={
                  liked
                    ? "Remove " + t.title + " from Liked Songs"
                    : "Save " + t.title + " to Liked Songs"
                }
                active={liked}
                disabled={false}
                className="track-save icon-button"
                onClick={() =>
                  gate(
                    () =>
                      void run(
                        () => library.like(trackKey(t)),
                        liked
                          ? "Removed from Liked Songs"
                          : "Added to Liked Songs",
                      ),
                  )
                }
              />}
              <span className="track-time">{fmt(t.duration)}</span>
              {!selection && <Button
                icon="more"
                label={"Options for " + t.title}
                className="icon-button"
                onClick={() => dialog({ kind: "options", track: t, playlist })}
              />}
            </div>
          );
        })}
      </div>
      {items.length > limit && (
        <button
          className="outline more-songs"
          onClick={() => setLimit((n) => n + 60)}
        >
          Show more songs
        </button>
      )}
    </>
  );
}
function Artist({
  username,
  playlistId,
  fullPlaylist = false,
}: {
  username: string;
  playlistId: string | null;
  fullPlaylist?: boolean;
}) {
  const { creators, catalog, play, gate, library, run, go, dialog } = useApp();
  const p = creators.find((p) => p.username === username);
  const [tab, setTab] = useState("Music"),
    [sort, setSort] = useState(playlistId ? "custom" : "likes"),
    [filter, setFilter] = useState("");
  if (!p) return <Empty title="This creator is no longer available." />;
  const list = fullPlaylist
    ? { id: "all", name: p.playlistName || `${p.name}'s playlist`, cover: p.playlistCover, description: "", trackIds: p.tracks.map(t => t.id) }
    : playlistId
    ? p.creatorPlaylists.find((p) => p.id === playlistId)
    : null;
  if (playlistId && !list)
    return <Empty title="This playlist is no longer available." />;
  const ownTracks = (
    list
      ? list.trackIds.flatMap((id) => {
          const t = p.tracks.find((t) => t.id === id);
          return t ? [t] : [];
        })
      : p.tracks
  ).filter((t) => t.title.toLowerCase().includes(filter.toLowerCase()));
  const sorted =
    sort === "custom"
      ? ownTracks
      : [...ownTracks].sort((a, b) =>
          sort === "title"
            ? a.title.localeCompare(b.title)
            : sort === "recent"
              ? (b.publishedAt || "").localeCompare(a.publishedAt || "")
              : comparePopularity(a, b),
        );
  return (
    <div className={`artist-page${list ? " is-playlist" : ""}`}>
      <div
        className={`artist-hero${list ? "" : " artist-hero-with-listeners"}`}
        style={{
          backgroundImage: `linear-gradient(0deg, ${list ? "var(--surface), #14243c55" : "#14243c, #14243c88"}), url(${boot.config.apiOrigin}/media/${encodeURIComponent(p.banner || p.tracks[0]?.artwork || p.avatar)})`,
        }}
      >
        <div className="page-back">
          <Button
            icon="back"
            label="Go back"
            className="icon-button"
            onClick={() => (history.length > 1 ? history.back() : go("/"))}
          />
        </div>
        <Art
          className="artist-avatar"
          catalog={catalog}
          file={list?.cover || p.avatar}
          priority
        />
        <div className="artist-heading">
          <p>{list ? "PLAYLIST" : "ARTIST"}</p>
          <h1>{list?.name || p.name}</h1>
          {list?.description && <p>{list.description}</p>}
          <span>
            {list ? list.trackIds.length : p.tracks.length} songs · {p.followers || "—"} Instagram followers
            {p.tiktokFollowers !== undefined && <> · {compact(p.tiktokFollowers)} TikTok followers</>}
          </span>
        </div>
        {!list && <dl className="artist-listeners">
          <dt>Monthly listeners</dt>
          <dd>{p.monthlyListeners.toLocaleString("en-US")}</dd>
        </dl>}
      </div>
      <div className="artist-body">
        <div className="artist-actions">
          <button
            className="primary play-circle"
            aria-label={"Play " + (list?.name || p.name)}
            disabled={!sorted.length}
            onClick={() => sorted[0] && play(sorted[0], sorted)}
          >
            <Icon name="play" size={27} filled />
          </button>
          <button
            className="outline"
            onClick={() =>
              gate(() => void run(() => library.follow(p.username)))
            }
          >
            {library.data.follows.includes(p.username) ? "Following" : "Follow"}
          </button>
          <Button
            icon="share"
            label="Copy artist link"
            className="icon-button"
            onClick={() =>
              void run(
                () =>
                  navigator.clipboard.writeText(
                    location.origin + "/artist/" + username + "/",
                  ),
                "Link copied",
              )
            }
          />
          <Button
            icon="more"
            label="Profile options"
            className="icon-button"
            onClick={() => dialog({ kind: "artist", creator: p })}
          />
          <div className="artist-controls">
            <input
              aria-label="Find a song in this playlist"
              placeholder="Find in playlist"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            />
            <select
              aria-label="Sort songs"
              value={sort}
              onChange={(e) => setSort(e.target.value)}
            >
              {list && <option value="custom">Custom order</option>}
              <option value="likes">{p.username === '_bloodydrums_' ? 'Most viewed' : 'Most liked'}</option>
              <option value="title">Title</option>
              <option value="recent">Recently added</option>
            </select>
          </div>
        </div>
        {!list && (
          <nav className="artist-tabs">
            {["Music", "Playlists", "About"].map((t) => (
              <button
                key={t}
                className={t === tab ? "selected" : ""}
                onClick={() => setTab(t)}
              >
                {t}
              </button>
            ))}
          </nav>
        )}
        {(tab === "Music" || list) && (
          <>
            <h2>{list ? "Songs" : "Popular"}</h2>
            {sorted.length ? (
              <Tracks items={sorted} />
            ) : (
              <Empty
                title="No songs found"
                description="Try a different song name."
              />
            )}
          </>
        )}
        {tab === "Playlists" && !list && (
          <>
            <h2>Artist playlists</h2>
            <div className="playlist-grid">
              <button className="playlist-card" onClick={() => setTab("Music")}>
                <Art file={p.tracks[0]?.artwork} catalog={catalog} />
                <strong>{p.playlistName || `${p.name}'s playlist`}</strong>
                <span>{p.tracks.length} songs</span>
              </button>
              {p.creatorPlaylists.map((l) => (
                <button
                  className="playlist-card"
                  key={l.id}
                  onClick={() =>
                    go(
                      "/artist/" +
                        username +
                        "/?playlist=" +
                        encodeURIComponent(l.id),
                    )
                  }
                >
                  <Art
                    file={p.tracks.find((t) => t.id === l.trackIds[0])?.artwork}
                    catalog={catalog}
                  />
                  <strong>{l.name}</strong>
                  <span>{l.trackIds.length} songs</span>
                </button>
              ))}
            </div>
          </>
        )}
        {tab === "About" && !list && (
          <div className="about-artist">
            <Art catalog={catalog} file={p.avatar} />
            <div>
              <h2>{p.name}</h2>
              <p className="bio">
                {p.biography || "Find their latest covers on Coverlane."}
              </p>
              <p>
                {compact(p.monthlyListeners)} monthly listeners on Coverlane
              </p>
              <a
                className="outline"
                href={"https://www.instagram.com/" + p.username + "/"}
                target="_blank"
                rel="noreferrer"
              >
                Instagram <Icon name="arrow" size={16} />
              </a>
            </div>
          </div>
        )}
        <Footer />
      </div>
    </div>
  );
}
function Search({ query, field }: { query: string; field: ReactNode }) {
  const { tracks, creators, user, library, run, go } = useApp();
  const q = query.trim().toLowerCase(),
    songs = tracks.filter((t) =>
      (t.title + " " + t.artist + " " + t.username).toLowerCase().includes(q),
    ),
    artists = creators.filter((p) =>
      (p.name + " " + p.username).toLowerCase().includes(q),
    );
  return (
    <div className="page search-page">
      {field && <><h1>Search</h1>{field}</>}
      {q ? (
        <>
          {field ? <h2>Search results</h2> : <h1>Search results</h1>}
          {artists.length > 0 && (
            <Section title="Artists">
              <CreatorCards creators={artists} />
            </Section>
          )}
          <Section title="Songs">
            {songs.length ? (
              <Tracks items={songs} />
            ) : (
              <Empty
                title="No results found"
                description={"Try another song or creator name."}
              />
            )}
          </Section>
        </>
      ) : user && library.data.searches.length ? (
        <Section title="Recent searches">
          <div className="recent-searches">
            {library.data.searches.map((q) => (
              <div key={q}>
                <button
                  onClick={() => {
                    go("/search?q=" + encodeURIComponent(q));
                  }}
                >
                  <Icon name="clock" />
                  {q}
                </button>
                <Button
                  icon="close"
                  label={"Remove recent search " + q}
                  onClick={() => void run(() => library.clearSearch(q))}
                />
              </div>
            ))}
          </div>
          <button
            className="outline"
            onClick={() => void run(() => library.clearSearch())}
          >
            Clear recent searches
          </button>
        </Section>
      ) : (
        <Empty
          title="Play what you love"
          description="Search for songs, covers and creators."
        />
      )}
    </div>
  );
}
function LibraryItems({ compact: small = false }: { compact?: boolean }) {
  const { library, creators, byKey, catalog, go } = useApp();
  const likedCount = library.data.likes.filter((key) => byKey.has(key)).length;
  return (
    <div className={`library-items ${small ? "compact" : ""}`}>
      <section className="library-personal" aria-label="Your playlists">
        <button className="library-item" onClick={() => go("/playlist/liked")}>
          <HeartArt />
          <span>
            <strong>Liked Songs</strong>
            <small>
              Pinned · {likedCount} {likedCount === 1 ? "song" : "songs"}
            </small>
          </span>
        </button>
        {library.data.playlists.map((p) => (
          <button
            className="library-item"
            key={p.id}
            onClick={() => go("/playlist/" + p.id)}
          >
            {p.track_ids.some((k) => byKey.has(k)) ? (
              <Art
                catalog={catalog}
                file={byKey.get(p.track_ids.find((k) => byKey.has(k))!)?.artwork}
              />
            ) : (
              <span className="playlist-placeholder">
                <Icon name="music" size={28} />
              </span>
            )}
            <span>
              <strong>{p.name}</strong>
              <small>
                Playlist · {p.track_ids.filter((k) => byKey.has(k)).length} songs
              </small>
            </span>
          </button>
        ))}
      </section>
      {creators.length > 0 && (
        <section className="library-catalog" aria-label="More playlists">
          <h2>More playlists</h2>
          <div className="library-catalog-items">
            {creators.map((creator) => (
              <AppLink
                className="library-item"
                key={creator.username}
                href={"/artist/" + creator.username + "/?view=songs"}
              >
                <Art catalog={catalog} file={creator.avatar || creator.tracks[0]?.artwork} />
                <span>
                  <strong>{creator.name}</strong>
                  <small>Playlist · {creator.tracks.length} tracks</small>
                </span>
              </AppLink>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
function LibraryView() {
  const { user, library, dialog } = useApp();
  return (
    <div className="page">
      <div className="section-heading">
        <h1>Your Library</h1>
        <button
          className="outline"
          onClick={() => dialog(user ? { kind: "create" } : { kind: "gate" })}
        >
          <Icon name="plus" />
          Create playlist
        </button>
      </div>
      {!user ? (
        <Empty
          title="Your favorites live here"
          description="Sign in to save songs, follow creators and build your own playlists."
        >
          <button className="primary" onClick={() => dialog({ kind: "gate" })}>
            Get started
          </button>
        </Empty>
      ) : (
        <>
          {library.error && (
            <p role="alert">
              {library.error}
              <button onClick={() => void library.reload()}>Retry</button>
            </p>
          )}
          <LibraryItems />
        </>
      )}
    </div>
  );
}
function PlaylistView({ id }: { id: string }) {
  const { user, library, byKey, catalog, play, dialog, go } = useApp();
  const [query, setQuery] = useState("");
  const liked = id === "liked",
    list = library.data.playlists.find((p) => p.id === id);
  if (!user) return <LibraryView />;
  if (library.loading && !liked && !list)
    return <Empty title="Loading your playlist…" />;
  if (!liked && !list)
    return (
      <Empty
        title="Playlist not found"
        description="It may have been removed."
      />
    );
  const name = liked ? "Liked Songs" : list!.name;
  const songs = (liked ? library.data.likes : list!.track_ids).flatMap((k) =>
      byKey.has(k) ? [byKey.get(k)!] : [],
    ),
    filtered = songs.filter((t) =>
      t.title.toLowerCase().includes(query.toLowerCase()),
    );
  return (
    <div className="playlist-page">
      <div className="playlist-hero">
        {liked ? (
          <HeartArt />
        ) : songs[0] ? (
          <Art catalog={catalog} file={songs[0].artwork} />
        ) : (
          <span className="playlist-placeholder">
            <Icon name="music" size={80} />
          </span>
        )}
        <div>
          <p>PRIVATE PLAYLIST</p>
          <h1>{name}</h1>
          {list?.description && <p>{list.description}</p>}
          <span>
            {library.data.profile?.display_name} · {songs.length} songs ·{" "}
            {Math.round(songs.reduce((n, t) => n + t.duration, 0) / 60)} min
          </span>
        </div>
      </div>
      <div className="artist-body">
        <div className="artist-actions">
          <button
            className="primary play-circle"
            disabled={!songs.length}
            aria-label={"Play " + name}
            onClick={() => songs[0] && play(songs[0], songs)}
          >
            <Icon name="play" filled size={28} />
          </button>
          {list && (
            <>
              <button
                className="outline"
                onClick={() => dialog({ kind: "rename", playlist: list })}
              >
                Edit playlist
              </button>
              <Button
                icon="trash"
                label="Delete playlist"
                onClick={() => dialog({ kind: "delete", playlist: list })}
              />
            </>
          )}
          <input
            className="playlist-filter"
            aria-label="Find in your playlist"
            placeholder="Find in playlist"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        {filtered.length ? (
          <Tracks items={filtered} playlist={list} />
        ) : (
          <Empty
            title={
              query
                ? "No matching songs"
                : "Let’s find something for your playlist"
            }
            description="Save the songs you want to hear again."
          >
            <button className="primary" onClick={() => go("/search")}>
              Find songs
            </button>
          </Empty>
        )}
      </div>
    </div>
  );
}
function SharedPlaylistView({ token }: { token: string }) {
  const { byKey, catalog, play } = useApp();
  const [snapshot, setSnapshot] = useState<{ name: string; owner: string; track_ids: string[]; cover_path?: string; cover_art?: { color: string; symbol: string; title: string } } | null>(null);
  const [cover, setCover] = useState(''), [loading, setLoading] = useState(true), [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        if (!/^[0-9a-f-]{36}$/i.test(token || '')) throw new Error('This playlist link is invalid.');
        const result = await supabase.rpc('cl_shared_playlist', { token });
        if (result.error) throw result.error;
        if (!active) return;
        setSnapshot(result.data);
        if (result.data?.cover_path) {
          const image = await supabase.storage.from('coverlane-listeners').createSignedUrl(result.data.cover_path, 3600);
          if (active) setCover(image.data?.signedUrl || '');
        }
      } catch { if (active) setError('Could not load this playlist. Please try again.'); }
      finally { if (active) setLoading(false); }
    })();
    return () => { active = false; };
  }, [token]);
  if (loading) return <Empty title="Loading playlist…" />;
  if (!snapshot) return <Empty title={error || 'This playlist is no longer shared.'} />;
  const songs = snapshot.track_ids.flatMap(key => byKey.has(key) ? [byKey.get(key)!] : []);
  const art = snapshot.cover_art;
  const symbols: Record<string, string> = { 'musical-notes': '♫', heart: '♥', moon: '☾', sparkles: '✦', headset: '♫' };
  return <div className="playlist-page"><div className="playlist-hero">
    {art ? <div style={{ width: 210, height: 210, flexShrink: 0, borderRadius: 4, background: `linear-gradient(${art.color}, #101824)`, display: 'grid', placeItems: 'center', padding: 16 }}><span style={{ fontSize: 76 }}>{symbols[art.symbol] || '♫'}</span><strong>{art.title}</strong></div> : cover ? <img src={cover} alt="Playlist cover" style={{ width: 210, height: 210, objectFit: 'cover', borderRadius: 4 }} /> : songs[0] ? <Art catalog={catalog} file={songs[0].artwork} /> : <span className="playlist-placeholder"><Icon name="music" size={80} /></span>}
    <div><p>SHARED PLAYLIST</p><h1>{snapshot.name}</h1><span>{snapshot.owner} · {songs.length} songs</span></div>
    </div><div className="artist-body"><div className="artist-actions"><button className="primary play-circle" disabled={!songs.length} aria-label={'Play ' + snapshot.name} onClick={() => songs[0] && play(songs[0], songs)}><Icon name="play" filled size={28} /></button></div>{songs.length ? <Tracks items={songs} /> : <Empty title="No available songs yet" description="Songs will appear here when the owner adds them." />}</div></div>;
}
function ListenerProfile() {
  const { user, library, dialog, byKey, go } = useApp();
  if (!user)
    return (
      <div className="page">
        <Empty
          title="Make yourself at home"
          description="Create an account to save your favorites."
        >
          <button className="primary" onClick={() => dialog({ kind: "gate" })}>
            Sign up or log in
          </button>
        </Empty>
      </div>
    );
  const p = library.data.profile;
  return (
    <div className="listener-page">
      <ProfilePhotos profile={p} />
      <div className="page profile-content">
        <div className="profile-heading">
          <div>
            <span className="eyebrow">YOUR PROFILE</span>
            <h1>{p?.display_name || "Listener"}</h1>
            <p>{p?.bio}</p>
            <span className="muted">
              {library.data.playlists.length + 1} playlists ·{" "}
              {library.data.follows.length} following
            </span>
          </div>
          <button
            className="outline"
            disabled={!p || library.loading}
            onClick={() => dialog({ kind: "profile" })}
          >
            Edit profile
          </button>
        </div>
        <div className="profile-tools">
          <CreatorEntry />
          <Button
            icon="settings"
            label="Settings"
            onClick={() => go("/settings")}
          >
            Settings
          </Button>
        </div>
        <Section title="Your playlists">
          <LibraryItems />
        </Section>
        {library.data.history.length > 0 && (
          <Section title="Recently played">
            <Tracks
              items={library.data.history.flatMap((k) =>
                byKey.has(k) ? [byKey.get(k)!] : [],
              )}
            />
          </Section>
        )}
      </div>
    </div>
  );
}
function ProfilePhotos({ profile }: { profile: Profile | null }) {
  const [urls, setUrls] = useState<Record<string, string>>({});
  useEffect(() => {
    let live = true;
    const paths = [profile?.avatar_path, profile?.banner_path].filter(
      (p): p is string => !!p,
    );
    if (paths.length)
      supabase.storage
        .from("coverlane-listeners")
        .createSignedUrls(paths, 3600)
        .then(({ data }) => {
          if (live)
            setUrls(
              Object.fromEntries(
                (data || [])
                  .filter((x) => x.path && x.signedUrl)
                  .map((x) => [x.path!, x.signedUrl!]),
              ),
            );
        });
    return () => {
      live = false;
    };
  }, [profile?.avatar_path, profile?.banner_path]);
  return (
    <div
      className="listener-banner"
      style={
        profile?.banner_path && urls[profile.banner_path]
          ? { backgroundImage: `url(${urls[profile.banner_path]})` }
          : undefined
      }
    >
      <span className="listener-avatar">
        {profile?.avatar_path && urls[profile.avatar_path] ? (
          <img src={urls[profile.avatar_path]} alt="Your profile" />
        ) : (
          (profile?.display_name || "L").slice(0, 1).toUpperCase()
        )}
      </span>
    </div>
  );
}
function Settings() {
  const { user, library, run, go, dialog, busy } = useApp();
  if (!user) return <LibraryView />;
  return (
    <div className="page settings-page">
      <h1>Settings</h1>
      <CreatorEntry />
      <section>
        <h2>Appearance</h2>
        <label>
          Color theme
          <select
            disabled={!library.data.profile || library.loading || busy}
            value={library.data.profile?.theme || "dark"}
            onChange={(e) =>
              void run(() =>
                library.saveProfile({
                  ...library.data.profile!,
                  theme: e.target.value as Profile["theme"],
                }),
              )
            }
          >
            <option value="dark">Dark</option>
            <option value="light">Light</option>
            <option value="system">Use device setting</option>
          </select>
        </label>
      </section>
      <section>
        <h2>Account</h2>
        <p>{user.email}</p>
        <button className="outline" onClick={() => go("/reset")}>
          Reset password
        </button>
        <button
          className="outline"
          onClick={() =>
            void run(async () => {
              const { error } = await supabase.auth.signOut();
              if (error) throw error;
              go("/");
            })
          }
        >
          Log out
        </button>
      </section>
      <section>
        <h2>Your data</h2>
        <p>
          Deleting your account removes your profile, saved songs, playlists and
          listening history.
        </p>
        <button
          className="danger-button"
          onClick={() => dialog({ kind: "deleteAccount" })}
        >
          Delete account
        </button>
      </section>
      <Footer />
    </div>
  );
}
function Dialogs({
  value,
  close,
  onAuth,
}: {
  value: Dialog;
  close: () => void;
  onAuth: (mode: string) => void;
}) {
  const {
    catalog,
    user,
    library,
    run,
    go,
    play,
    busy,
    notify,
    dialog: openDialog,
  } = useApp();
  const [name, setName] = useState(
      value.kind === "rename" ? value.playlist.name : "",
    ),
    [description, setDescription] = useState(
      value.kind === "rename" ? value.playlist.description : "",
    ),
    [error, setError] = useState("");
  if (value.kind === "gate")
    return (
      <Modal
        title={value.preview ? "Keep listening with a free account" : "Start listening with a free Coverlane account"}
        onClose={close}
        className="signup-gate"
      >
        <div className="gate-art">
          <Art catalog={catalog} file={value.track?.artwork} priority />
        </div>
        <div className="gate-copy">
          <h1>
            {value.preview ? "Keep listening with a free account" : <>Start listening with a<br className="desktop-break" /> free Coverlane account</>}
          </h1>
          {value.preview && <p>Enjoy full songs and save your favorites on Coverlane.</p>}
          <button className="primary" onClick={() => onAuth("signup")}>
            Sign up for free
          </button>
          <p>
            Already have an account?{" "}
            <button className="text-link" onClick={() => onAuth("login")}>
              Log in
            </button>
          </p>
        </div>
      </Modal>
    );
  if (value.kind === "artist")
    return (
      <Modal title="Artist options" onClose={close} className="track-menu">
        <h2>{value.creator.name}</h2>
        <button onClick={() => { close(); const track = value.creator.tracks[0]; if (track) play(track, value.creator.tracks, `artist:${value.creator.username}`); }}><Icon name="play" /> Play all tracks</button>
        <button aria-label="Copy artist link" onClick={() => void run(() => navigator.clipboard.writeText(`${location.origin}/artist/${value.creator.username}/`), "Link copied")}><Icon name="share" /> Share profile</button>
        <a
          href={"https://www.instagram.com/" + value.creator.username + "/"}
          target="_blank"
          rel="noreferrer"
        >
          Open Instagram
        </a>
        <a
          href={
            "/copyright/?artist=" +
            encodeURIComponent(value.creator.username) +
            "#report"
          }
        >
          Report a rights concern
        </a>
      </Modal>
    );
  if (value.kind === "profile") return <ProfileEditor close={close} />;
  if (value.kind === "create" || value.kind === "rename") {
    const create = value.kind === "create";
    async function submit(e: FormEvent) {
      e.preventDefault();
      setError("");
      await run(async () => {
        try {
          if (create) {
            const p = await library.create(
              name,
              value.kind === "create" && value.track
                ? [trackKey(value.track)]
                : [],
            );
            close();
            go("/playlist/" + p.id);
          } else if (value.kind === "rename") {
            await library.rename(value.playlist.id, name, description);
            close();
          }
        } catch (e) {
          setError(errorText(e));
          throw e;
        }
      });
    }
    return (
      <Modal
        title={create ? "Create playlist" : "Edit playlist"}
        onClose={close}
      >
        <h2>{create ? "Create a playlist" : "Edit playlist"}</h2>
        <form onSubmit={submit}>
          <label>
            Name
            <input
              autoFocus
              required
              maxLength={100}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="My playlist"
            />
          </label>
          {!create && (
            <label>
              Description
              <textarea
                maxLength={500}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Add a description"
              />
            </label>
          )}
          {error && (
            <p role="alert" className="form-error">
              {error}
            </p>
          )}
          <button className="primary" disabled={busy}>
            {busy ? "Saving…" : create ? "Create" : "Save"}
          </button>
        </form>
      </Modal>
    );
  }
  if (value.kind === "delete")
    return (
      <Modal title="Delete playlist" onClose={close}>
        <h2>Delete “{value.playlist.name}”?</h2>
        <p>The songs will stay on Coverlane.</p>
        <div className="dialog-actions">
          <button className="outline" onClick={close}>
            Cancel
          </button>
          <button
            className="danger-button"
            disabled={busy}
            onClick={() =>
              void run(async () => {
                await library.delete(value.playlist.id);
                close();
                go("/library");
              }, "Playlist deleted")
            }
          >
            Delete
          </button>
        </div>
      </Modal>
    );
  if (value.kind === "deleteAccount")
    return (
      <Modal title="Delete your account" onClose={close}>
        <h2>Delete your account?</h2>
        <p>
          Your saved songs, playlists, photos and history will be permanently
          removed. This cannot be undone.
        </p>
        <label>
          Type DELETE to confirm
          <input value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <button
          className="danger-button"
          disabled={name !== "DELETE" || busy}
          onClick={() =>
            void run(async () => {
              await webRequest("account", undefined, "DELETE");
              await supabase.auth.signOut({ scope: "local" });
              close();
              go("/");
            }, "Account deleted")
          }
        >
          Delete account permanently
        </button>
      </Modal>
    );
  if (value.kind === "save") {
    const key = trackKey(value.track),
      liked = library.data.likes.includes(key);
    return (
      <Modal title="Save to playlist" onClose={close}>
        <h2>Save to playlist</h2>
        <button
          className="save-row"
          aria-pressed={liked}
          disabled={busy}
          onClick={() =>
            void run(
              () => library.like(key),
              liked ? "Removed from Liked Songs" : "Added to Liked Songs",
            )
          }
        >
          <HeartArt />
          <span>Liked Songs</span>
          <Icon name={liked ? "check" : "plus"} />
        </button>
        {library.data.playlists.map((p) => (
          <button
            className="save-row"
            key={p.id}
            aria-pressed={p.track_ids.includes(key)}
            disabled={busy}
            onClick={() =>
              void run(
                () => library.add(p.id, key, !p.track_ids.includes(key)),
                p.track_ids.includes(key)
                  ? "Removed from playlist"
                  : "Added to playlist",
              )
            }
          >
            <span className="playlist-placeholder">
              <Icon name="music" />
            </span>
            <span>{p.name}</span>
            <Icon name={p.track_ids.includes(key) ? "check" : "plus"} />
          </button>
        ))}
        <button
          className="outline"
          onClick={() => {
            openDialog({ kind: "create", track: value.track });
          }}
        >
          <Icon name="plus" />
          New playlist
        </button>
      </Modal>
    );
  }
  if (value.kind === "options") {
    const t = value.track;
    return (
      <Modal
        title={"Options for " + t.title}
        onClose={close}
        className="track-menu"
      >
        <h2>{t.title}</h2>
        <button
          onClick={() => {
            close();
            play(t);
          }}
        >
          <Icon name="play" />
          Play
        </button>
        <MenuSave track={t} />
        {user && (
          <>
            <button
              onClick={() => {
                playback.add(t);
                close();
                notify("Added to queue");
              }}
            >
              <Icon name="queue" />
              Add to queue
            </button>
            {value.playlist && (
              <button
                onClick={() =>
                  void run(async () => {
                    await library.add(value.playlist!.id, trackKey(t), false);
                    close();
                  }, "Removed from playlist")
                }
              >
                <Icon name="trash" />
                Remove from this playlist
              </button>
            )}
          </>
        )}
        <button
          onClick={() => {
            close();
            go("/artist/" + t.username + "/");
          }}
        >
          <Icon name="user" />
          Go to artist
        </button>
        <button
          onClick={() =>
            void run(
              () =>
                navigator.clipboard.writeText(
                  location.origin + "/artist/" + t.username + "/?track=" + t.id,
                ),
              "Song link copied",
            )
          }
        >
          <Icon name="share" />
          Copy song link
        </button>
        <a
          href={
            "/copyright/?artist=" +
            encodeURIComponent(t.username) +
            "&track=" +
            encodeURIComponent(t.id) +
            "#report"
          }
        >
          <Icon name="mail" />
          Report copyright issue
        </a>
        {t.sourceUrl && (
          <a href={t.sourceUrl} target="_blank" rel="noreferrer">
            <Icon name="video" />
            Original Reel
          </a>
        )}
      </Modal>
    );
  }
  return null;
}
function MenuSave({ track }: { track: Track }) {
  const { gate, dialog } = useApp();
  return (
    <button onClick={() => gate(() => dialog({ kind: "save", track }))}>
      <Icon name="plus" />
      Save to playlist
    </button>
  );
}
function ProfileEditor({ close }: { close: () => void }) {
  const { library, user, run, busy } = useApp();
  const [draft, setDraft] = useState<Profile>(library.data.profile!),
    [files, setFiles] = useState<{ avatar?: File; banner?: File }>({}),
    [error, setError] = useState("");
  async function submit(e: FormEvent) {
    e.preventDefault();
    await run(async () => {
      try {
        const p = { ...draft };
        for (const key of ["avatar", "banner"] as const) {
          const file = files[key];
          if (!file) continue;
          if (
            !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
            file.size > 2097152
          )
            throw new Error("Use a JPG, PNG or WebP smaller than 2 MB.");
          const path =
            user!.id +
            "/" +
            crypto.randomUUID() +
            "." +
            (file.type === "image/jpeg" ? "jpg" : file.type.split("/")[1]);
          const { error } = await supabase.storage
            .from("coverlane-listeners")
            .upload(path, file);
          if (error) throw error;
          p[key === "avatar" ? "avatar_path" : "banner_path"] = path;
        }
        await library.saveProfile(p);
        close();
      } catch (e) {
        setError(errorText(e));
        throw e;
      }
    }, "Profile saved");
  }
  return (
    <Modal title="Edit profile" onClose={close}>
      <h2>Edit profile</h2>
      <form onSubmit={submit}>
        <label>
          Display name
          <input
            required
            maxLength={80}
            value={draft?.display_name || ""}
            onChange={(e) =>
              setDraft((p) => ({ ...p, display_name: e.target.value }))
            }
          />
        </label>
        <label>
          Bio
          <textarea
            aria-label="Bio"
            maxLength={500}
            value={draft?.bio || ""}
            onChange={(e) => setDraft((p) => ({ ...p, bio: e.target.value }))}
          />
        </label>
        <label>
          Profile photo
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) =>
              setFiles((f) => ({ ...f, avatar: e.target.files?.[0] }))
            }
          />
        </label>
        <label>
          Banner photo
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) =>
              setFiles((f) => ({ ...f, banner: e.target.files?.[0] }))
            }
          />
        </label>
        <small>JPG, PNG or WebP · Up to 2 MB each</small>
        {error && (
          <p role="alert" className="form-error">
            {error}
          </p>
        )}
        <button className="primary" disabled={busy}>
          Save
        </button>
      </form>
    </Modal>
  );
}
