import { HOME_INTRO } from './page-meta.mjs';
import { comparePopularity, engagementCount, usesViews } from './engagement.mjs';
import { playlistDuration, playlistTone } from './playlist-presentation.mjs';
import { LEADERBOARD_DESCRIPTION, rankCreators } from './leaderboard.mjs';

export const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const jsonData = (value) => JSON.stringify(value).replace(/</g, '\\u003c');
const artistPath = (artist) => `/artist/${encodeURIComponent(artist.username)}/`;
const playlistPath = (artist) => `/playlist/artist/${encodeURIComponent(artist.username)}`;
const trackPath = (artist, track) => `${artistPath(artist)}?track=${encodeURIComponent(track.id)}`;
const sorted = (artist) => [...artist.tracks].sort(comparePopularity);
const duration = (seconds) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
const compactFollowers = value => Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(value);
export function publicImage(file, siteUrl, apiOrigin) {
  if (!file) return siteUrl + '/assets/coverlane-v2.png';
  if (file.startsWith('assets/') || file.startsWith('/assets/')) return new URL(file, siteUrl + '/').href;
  return `${apiOrigin}/media/${encodeURIComponent(file)}`;
}
export function metadataTags(page, siteUrl, apiOrigin) {
  const image = publicImage(page.artist?.avatar, siteUrl, apiOrigin);
  const imageAlt = page.artist ? `${page.artist.name} on Coverlane` : 'Coverlane — music covers and creators';
  return `<title>${escapeHtml(page.title)}</title>
<meta name="description" content="${escapeHtml(page.description)}">
<meta name="robots" content="${escapeHtml(page.robots)}">
<link rel="canonical" href="${escapeHtml(page.canonical)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Coverlane">
<meta property="og:locale" content="en_US">
<meta property="og:title" content="${escapeHtml(page.title)}">
<meta property="og:description" content="${escapeHtml(page.description)}">
<meta property="og:url" content="${escapeHtml(page.canonical)}">
<meta property="og:image" content="${escapeHtml(image)}">
<meta property="og:image:alt" content="${escapeHtml(imageAlt)}">
<meta name="twitter:card" content="summary">
<meta name="twitter:title" content="${escapeHtml(page.title)}">
<meta name="twitter:description" content="${escapeHtml(page.description)}">
<meta name="twitter:image" content="${escapeHtml(image)}">
<meta name="twitter:image:alt" content="${escapeHtml(imageAlt)}">`;
}

export function siteIdentity(siteUrl) {
  const website = { '@type': 'WebSite', '@id': `${siteUrl}/#website`, url: `${siteUrl}/`, name: 'Coverlane', alternateName: 'Coverlane.app', description: 'Listen to music covers and discover creators and playlists on Coverlane.', inLanguage: 'en', publisher: { '@id': `${siteUrl}/#organization` } };
  const organization = { '@type': 'Organization', '@id': `${siteUrl}/#organization`, name: 'Coverlane', url: `${siteUrl}/`, logo: { '@type': 'ImageObject', url: `${siteUrl}/assets/coverlane-mark-v2.png`, width: 120, height: 120 } };
  return { '@context': 'https://schema.org', '@graph': [website, organization] };
}

export function structuredData(page, catalog, siteUrl, apiOrigin, { includeSiteIdentity = true } = {}) {
  if (!['home', 'artist', 'playlist', 'leaderboard'].includes(page.kind)) return null;
  const graph = includeSiteIdentity ? siteIdentity(siteUrl)['@graph'] : [];
  const webPage = { '@type': 'CollectionPage', '@id': `${page.canonical}#webpage`, url: page.canonical, name: page.title, description: page.description, isPartOf: { '@id': `${siteUrl}/#website` }, inLanguage: 'en' };
  if (page.artist) {
    const artist = page.artist;
    const performer = { '@type': 'MusicGroup', '@id': `${siteUrl}${artistPath(artist)}#artist`, name: artist.name, url: siteUrl + artistPath(artist), image: publicImage(artist.avatar, siteUrl, apiOrigin), sameAs: [`https://www.instagram.com/${encodeURIComponent(artist.username)}/`] };
    const recordings = page.tracks.slice(0, page.kind === 'playlist' ? page.tracks.length : 10).map((track) => ({ '@type': 'MusicRecording', name: track.title, url: siteUrl + trackPath(artist, track), duration: `PT${Math.max(0, Math.round(track.duration || 0))}S`, byArtist: { '@id': performer['@id'] } }));
    graph.push(performer);
    if (page.kind === 'playlist') {
      const playlist = { '@type': 'MusicPlaylist', '@id': `${page.canonical}#playlist`, name: page.name, url: page.canonical, numTracks: page.tracks.length, track: recordings };
      graph.push(playlist);
      webPage.mainEntity = { '@id': playlist['@id'] };
    } else {
      webPage.about = { '@id': performer['@id'] };
      webPage.mainEntity = { '@type': 'ItemList', itemListElement: recordings.map((recording, i) => ({ '@type': 'ListItem', position: i + 1, item: recording })) };
    }
    const crumbs = [{ name: 'Coverlane', item: siteUrl + '/' }, { name: page.kind === 'playlist' ? 'Most loved playlists' : 'Popular Artists', item: siteUrl + (page.kind === 'playlist' ? '/?view=playlists' : '/?view=artists') }, { name: page.name, item: page.canonical }];
    graph.push({ '@type': 'BreadcrumbList', '@id': `${page.canonical}#breadcrumb`, itemListElement: crumbs.map((crumb, i) => ({ '@type': 'ListItem', position: i + 1, ...crumb })) });
    webPage.breadcrumb = { '@id': `${page.canonical}#breadcrumb` };
  } else if (page.kind === 'leaderboard') {
    webPage.mainEntity = { '@type': 'ItemList', itemListElement: rankCreators(catalog?.playlists || []).map(({ creator, rank }) => ({ '@type': 'ListItem', position: rank, name: creator.name, url: siteUrl + artistPath(creator) })) };
  } else if (!page.view || page.view === 'artists') {
    webPage.mainEntity = { '@type': 'ItemList', itemListElement: (catalog?.playlists || []).slice(0, page.view ? undefined : 8).map((artist, i) => ({ '@type': 'ListItem', position: i + 1, name: artist.name, url: siteUrl + artistPath(artist) })) };
  }
  graph.push(webPage);
  return { '@context': 'https://schema.org', '@graph': graph };
}

const icon = (name) => {
  const paths = { home: 'M3 10 12 3l9 7v11h-6v-7H9v7H3Z', search: 'M21 21l-5-5M18 10a8 8 0 1 1-16 0 8 8 0 0 1 16 0', library: 'M3 3v18M8 3v18M13 3l6-1 4 18-6 1Z', user: 'M20 21v-2a7 7 0 0 0-14 0v2M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0', play: 'm7 3 15 9-15 9Z', back: 'm15 5-7 7 7 7' };
  return `<svg width="22" height="22" viewBox="0 0 24 24" fill="${name === 'play' ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="${paths[name]}"/></svg>`;
};
const footer = () => `<nav class="site-links" aria-label="Legal"><a href="/privacy/">Privacy</a><a href="/terms/">Terms</a><a href="/copyright/">Copyright</a><a href="/support/">Support</a><span>© ${new Date().getFullYear()} Coverlane</span></nav>`;
export function publicSnapshot(page, catalog, siteUrl, apiOrigin) {
  if (!['home', 'artist', 'playlist', 'leaderboard'].includes(page.kind)) return `<main class="fatal"><h1>${escapeHtml(page.name)}</h1><p>${page.kind === 'missing' ? 'This page is no longer available.' : 'Enable JavaScript to sign in and use your Coverlane account.'}</p><a href="/">Explore Coverlane</a></main>`;
  const creators = catalog?.playlists || [];
  const image = (file, priority = false, className = '', size = 300) => {
    const prepared = catalog?.artwork?.expiresAt > Date.now() + 10000 && catalog.artwork.urls[file];
    const src = prepared || publicImage(file, siteUrl, apiOrigin);
    return `<img src="${escapeHtml(src)}" alt="" width="${size}" height="${size}" class="${className}" loading="${priority ? 'eager' : 'lazy'}" decoding="async"${priority ? ' fetchpriority="high"' : ''}>`;
  };
  const songCards = (tracks) => `<div class="song-grid">${tracks.map((track, i) => `<article class="song-card"><a class="cover-button" href="${escapeHtml(trackPath(track.creator, track))}" aria-label="Play ${escapeHtml(track.title)}">${image(track.artwork, i < 4)}<span class="card-play">${icon('play')}</span></a><a class="song-card-title" href="${escapeHtml(trackPath(track.creator, track))}">${escapeHtml(track.title)}</a><a class="artist-link" href="${artistPath(track.creator)}">${escapeHtml(track.creator.name)}</a></article>`).join('')}</div>`;
  const creatorCards = (artists) => `<div class="creator-grid">${artists.map((artist) => `<a class="creator-card" href="${artistPath(artist)}">${image(artist.avatar)}<strong>${escapeHtml(artist.name)}</strong><span>Artist</span></a>`).join('')}</div>`;
  const playlistArt = (tracks) => `<span class="playlist-art${tracks.length === 1 ? ' single-cover' : ''}">${tracks.slice(0, 4).map((t) => image(t.artwork)).join('')}<span class="playlist-art-label">Best of</span></span>`;
  const collections = creators.filter((p) => p.tracks.length).map((p) => ({ ...p, top: sorted(p).slice(0, 15) })).sort((a, b) => b.top.reduce((n, t) => n + t.likeCount, 0) - a.top.reduce((n, t) => n + t.likeCount, 0) || a.username.localeCompare(b.username));
  const playlistCards = (playlists) => `<div class="song-grid public-playlists">${playlists.map((p) => `<article class="song-card"><a class="cover-button" href="${playlistPath(p)}" aria-label="Open Best of ${escapeHtml(p.name)}">${playlistArt(p.top)}</a><a class="song-card-title" href="${playlistPath(p)}">Best of ${escapeHtml(p.name)}</a><span class="playlist-card-meta">Playlist · ${p.top.length} songs</span></article>`).join('')}</div>`;
  let firstSection = true;
  const section = (title, content, href) => { const heading = firstSection ? 'h1' : 'h2'; firstSection = false; return `<section class="music-section"><div class="section-heading"><${heading}>${title}</${heading}>${href ? `<a class="text-link" href="${href}">Show all</a>` : ''}</div>${content}</section>`; };
  let content;
  const nativeHome = page.kind === 'home' && !['music', 'artists', 'playlists'].includes(page.view);
  if (page.kind === 'leaderboard') {
    const rankings = rankCreators(creators);
    const rows = rankings.map(({ creator, rank }) => `<li value="${rank}"><a class="leaderboard-row${rank === 1 ? ' leaderboard-leader' : ''}" href="${artistPath(creator)}" aria-label="${escapeHtml(`Rank ${rank}: ${creator.name}, ${creator.monthlyListeners.toLocaleString('en-US')} monthly listeners`)}"><span class="leaderboard-rank">${rank}</span>${image(creator.avatar, true, '', 56)}<span class="leaderboard-creator"><strong>${escapeHtml(creator.name)}</strong><span>@${escapeHtml(creator.username)}</span></span><strong class="leaderboard-count">${creator.monthlyListeners.toLocaleString('en-US')}</strong></a></li>`).join('');
    content = `<div class="page leaderboard-page"><header class="leaderboard-header"><span class="leaderboard-eyebrow">COVERLANE CHARTS</span><h1>Creator leaderboard</h1><p>The creators you’re listening to.</p><div class="leaderboard-summary"><span>${rankings.length} creators · Last 30 days</span><span class="leaderboard-status">Latest rankings</span></div></header><div class="leaderboard-columns" aria-hidden="true"><span>#</span><span>Creator</span><span>Monthly listeners</span></div><ol class="leaderboard-list" aria-label="Creator rankings by monthly listeners">${rows}</ol>${rankings.length ? '' : '<p class="leaderboard-empty">Rankings are unavailable right now. Please try again shortly.</p>'}<p class="leaderboard-explanation">${LEADERBOARD_DESCRIPTION}</p>${footer()}</div>`;
  } else if (nativeHome) {
    const filters = [[null, 'All'], ['covers', 'Covers'], ['mixes', 'Your mixes']];
    const featured = collections[0], track = featured?.top[0];
    content = `<div class="page native-home-page"><div class="native-home-heading"><a class="home-profile" href="/login" aria-label="Your profile">${icon('user')}</a><nav class="native-home-filters" aria-label="Browse Home">${filters.map(([view, label]) => `<a href="${view ? `/?view=${view}` : '/'}" class="${page.view === view ? 'selected' : ''}">${label}</a>`).join('')}</nav></div>`;
    if (!page.view && track) content += `<section class="random-song-card" aria-label="Random song"><div class="random-card-heading"><span>A new favorite is next</span></div><a class="random-cover" href="${escapeHtml(trackPath(featured, track))}" aria-label="Play ${escapeHtml(track.title)}">${image(track.artwork, true)}</a><div class="random-card-metadata"><h1>${escapeHtml(track.title)}</h1><a href="${artistPath(featured)}">${escapeHtml(featured.name)}</a></div><div class="random-card-controls"><a class="random-play" href="${escapeHtml(trackPath(featured, track))}" aria-label="Play random song">${icon('play')}</a></div></section>`;
    if (page.view !== 'covers') content += `<section class="home-shelf"><h2>To get you started</h2><div class="home-mix-shelf">${collections.slice(0, 6).map(p => `<a class="home-mix-card" href="${playlistPath(p)}"><span class="home-mix-art">${image(p.avatar)}<strong>${escapeHtml(p.name)} Mix</strong></span><span class="home-mix-description">Covers from ${escapeHtml(p.name)}. Picked for your first listen.</span></a>`).join('')}</div></section>`;
    if (page.view === 'covers') content += '<section class="home-shelf"><h1>Your favorite covers</h1><p>Sign in to discover your personal selections.</p><a class="primary" href="/login">Log in</a></section>';
    if (!page.view) content += `<section class="home-shelf"><div class="home-leaderboard-heading"><h2>Popular artists</h2><a href="/leaderboard">Leaderboard →</a></div><div class="home-artist-grid">${creators.map(p => `<a href="${artistPath(p)}">${image(p.avatar)}<strong>${escapeHtml(p.name)}</strong></a>`).join('')}</div></section>`;
    content += `<section class="home-about"><h2>Music covers, all in one place</h2><p>${HOME_INTRO}</p></section>${footer()}</div>`;
  } else if (page.kind === 'home') {
    const lists = creators.map((p) => sorted(p).slice(0, 15).map((t) => ({ ...t, creator: p })));
    const recommendations = Array.from({ length: 15 }, (_, i) => lists.flatMap((list) => list[i] || [])).flat();
    const filters = [[null, 'All'], ['music', 'Music'], ['artists', 'Artists'], ['playlists', 'Playlists']];
    content = `<div class="page home-page"><nav class="filter-chips" aria-label="Browse music">${filters.map(([view, title]) => `<a href="${view ? `/?view=${view}` : '/'}" class="${page.view === view ? 'selected' : ''}">${title}</a>`).join('')}</nav>`;
    if (page.view !== 'artists' && page.view !== 'playlists') content += section('Trending Songs', songCards(recommendations.slice(0, page.view ? 60 : 8)), !page.view && '/?view=music');
    if (!page.view || page.view === 'artists') content += section('Popular Artists', creatorCards(page.view ? creators : creators.slice(0, 8)), !page.view && '/?view=artists');
    if (page.view !== 'artists') content += section('Most loved playlists', playlistCards(page.view === 'playlists' ? collections : collections.slice(0, 8)), page.view !== 'playlists' && '/?view=playlists');
    content += `<section class="home-about"><h2>Music covers, all in one place</h2><p>${HOME_INTRO}</p></section>${footer()}</div>`;
  } else {
    const artist = page.artist;
    const tracks = page.tracks.slice(0, page.kind === 'playlist' ? page.tracks.length : 10);
    const rows = (engagement, visibleTracks = tracks) => `<div class="track-list" role="list" aria-label="Songs">${visibleTracks.map((track, i) => `<div role="listitem" class="track-row"><a class="track-main" href="${escapeHtml(trackPath(artist, track))}"><span class="track-number">${i + 1}</span>${image(track.artwork, false, '', 50)}<span class="track-copy"><strong>${escapeHtml(track.title)}</strong><span>${engagement ? engagementCount(track) < 0 ? 'Popularity unavailable' : `${engagementCount(track).toLocaleString('en-US')} ${usesViews(track) ? 'views' : 'likes'}` : escapeHtml(artist.name)}</span></span><span class="track-likes">${engagementCount(track) < 0 ? '—' : engagementCount(track).toLocaleString('en-US')}</span></a><span></span><span class="track-time">${duration(track.duration)}</span></div>`).join('')}</div>`;
    if (page.kind === 'artist') {
      const allSongs = `${artistPath(artist)}?view=songs`;
      content = `<div class="artist-page artist-profile mobile-artist-preview"><header class="artist-hero native-artist-hero">
        <div class="profile-banner">${image(artist.banner || tracks[0]?.artwork || artist.avatar, true, 'profile-banner-image')}<div class="profile-banner-controls"><a class="button profile-round" href="/" aria-label="Go back">${icon('back')}</a><a class="button profile-round" href="${allSongs}" aria-label="Browse all songs">${icon('search')}</a></div></div>
        <div class="profile-identity">${image(artist.avatar, true, 'artist-avatar')}<a class="profile-follow" href="/login">Follow</a><h1>${escapeHtml(artist.name)}</h1><p class="profile-handle">@${escapeHtml(artist.username)}</p>${artist.biography ? `<p class="profile-bio">${escapeHtml(artist.biography)}</p>` : ''}
        <dl class="profile-stats${artist.tiktokFollowers !== undefined ? ' with-tiktok' : ''}" aria-label="Artist statistics"><div><dt>Tracks</dt><dd>${artist.tracks.length.toLocaleString('en-US')}</dd></div><div><dt>IG followers</dt><dd>${escapeHtml(artist.followers || '—')}</dd></div>${artist.tiktokFollowers !== undefined ? `<div><dt>TikTok followers</dt><dd>${compactFollowers(artist.tiktokFollowers)}</dd></div>` : ''}<div><dt>Monthly listeners</dt><dd>${(artist.monthlyListeners || 0).toLocaleString('en-US')}</dd></div></dl>
        <div class="profile-actions"><a class="primary artist-open-playlist" href="${allSongs}">${icon('play')}Open playlist</a></div></div></header>
        <div class="artist-body profile-body"><nav class="artist-tabs" aria-label="Artist sections"><a class="selected" href="#popular">Music</a><a href="${allSongs}">Playlists</a><a href="#about-artist">About</a></nav><h2 id="popular">Popular</h2>${rows(true)}<a class="outline artist-see-all" href="${allSongs}">See all ${artist.tracks.length} songs</a>
        <section class="home-about" id="about-artist"><h2>About ${escapeHtml(artist.name)}</h2><p class="bio">${escapeHtml(artist.biography || `Music by @${artist.username}.`)}</p></section>${footer()}</div></div>`;
      content += `<div class="artist-page desktop-artist-preview"><div class="artist-hero artist-hero-with-listeners" style="background-image:linear-gradient(0deg,#14243c,#14243c88),url(${escapeHtml(publicImage(artist.banner || tracks[0]?.artwork || artist.avatar, siteUrl, apiOrigin))})">${image(artist.avatar, true, 'artist-avatar')}<div class="artist-heading"><p>ARTIST</p><h1>${escapeHtml(artist.name)}</h1><span>${artist.tracks.length} songs · ${escapeHtml(artist.followers || '—')} Instagram followers${artist.tiktokFollowers !== undefined ? ` · ${compactFollowers(artist.tiktokFollowers)} TikTok followers` : ''}</span></div><dl class="artist-listeners"><dt>Monthly listeners</dt><dd>${(artist.monthlyListeners || 0).toLocaleString('en-US')}</dd></dl></div><div class="artist-body"><div class="artist-actions"><a class="primary play-circle" href="${escapeHtml(trackPath(artist, tracks[0] || { id: '' }))}" aria-label="Play ${escapeHtml(artist.name)}">${icon('play')}</a><a class="outline" href="${playlistPath(artist)}">Best of playlist</a></div><h2>Popular songs</h2>${rows(false, page.tracks.slice(0, 60))}${artist.biography ? `<section class="home-about"><h2>About ${escapeHtml(artist.name)}</h2><p class="bio">${escapeHtml(artist.biography)}</p></section>` : ''}${footer()}</div></div>`;
    } else {
      const playlistLabel = page.view === 'songs' ? 'All songs' : page.canonical.includes('?playlist=') ? 'Creator playlist' : 'Best of';
      const art = playlistArt(page.tracks).replace('Best of</span>', `${playlistLabel}</span>`);
      const list = artist.creatorPlaylists?.find(p => p.id === new URL(page.canonical).searchParams.get('playlist'));
      const cover = list?.cover || (page.view === 'songs' ? artist.playlistCover : null) || tracks[0]?.artwork || artist.avatar;
      const playHref = escapeHtml(trackPath(artist, tracks[0] || { id: '' }));
      content = `<div class="artist-page is-playlist mobile-creator-playlist mobile-playlist-preview" style="--playlist-tone:${playlistTone(tracks[0]?.color)}"><header class="artist-hero creator-playlist-hero"><div class="playlist-back-row"><a class="button profile-round" href="${artistPath(artist)}" aria-label="Go back">${icon('back')}</a></div>${image(cover, true, 'creator-playlist-cover')}<h1>${escapeHtml(page.name)}</h1><a class="playlist-creator" href="${artistPath(artist)}">${image(artist.avatar, false, '', 24)}<strong>@${escapeHtml(artist.username)}</strong></a><p class="creator-playlist-meta">${page.tracks.length} tracks · ${playlistDuration(page.tracks.reduce((n, t) => n + t.duration, 0))}</p><div class="creator-playlist-actions">${image(cover, false, 'playlist-mini-cover', 34)}<a class="profile-round" href="/signup" aria-label="Follow">+</a><a class="profile-round" href="${artistPath(artist)}" aria-label="View artist">…</a><a class="primary play-circle" style="margin-left:auto" href="${playHref}" aria-label="Play ${escapeHtml(page.name)}">${icon('play')}</a></div></header><div class="artist-body">${rows(false)}${footer()}</div></div>`;
      content += `<div class="playlist-page desktop-playlist-preview"><div class="playlist-hero">${art}<div><p>PUBLIC PLAYLIST</p><h1>${escapeHtml(page.name)}</h1><p>Music by ${escapeHtml(artist.name)}.</p><span>Coverlane · ${page.tracks.length} songs · ${Math.round(page.tracks.reduce((n, t) => n + t.duration, 0) / 60)} min</span></div></div><div class="artist-body"><div class="artist-actions"><a class="primary play-circle" href="${playHref}" aria-label="Play ${escapeHtml(page.name)}">${icon('play')}</a><a class="outline" href="${artistPath(artist)}">View artist</a></div><h2>Songs</h2>${rows(false)}${footer()}</div></div>`;
    }
  }
  if (!catalog && page.kind === 'home') content = `<div class="skeleton-grid" role="status" aria-label="Loading music">${'<div></div>'.repeat(12)}</div>`;
  return `<a class="skip-link" href="#main">Skip to content</a><div class="web-app seo-shell${nativeHome ? ' native-home' : ''}${page.kind === 'artist' ? ' artist-profile-layout' : ''}"><header class="topbar"><a class="brand" href="/" aria-label="Coverlane home"><img src="/assets/coverlane-mark-v2.png" width="36" height="36" alt=""><span>Coverlane<span class="brand-dot">.</span></span></a><a class="button home-button icon-button" href="/" aria-label="Home">${icon('home')}</a><form class="global-search" role="search" action="/search">${icon('search')}<input name="q" aria-label="Search songs and creators" placeholder="What do you want to play?"><span class="search-shortcut" aria-hidden="true">⌘ K</span></form><nav class="account-nav"><span class="app-coming-soon">App Coming Soon</span><a class="signup-header" href="/signup">Sign up</a><a class="white-button" href="/login">Log in</a></nav></header><aside class="sidebar"><div class="library-heading"><a href="/library">Your Library</a></div><div class="sidebar-scroll"><div class="guest-library"><h3>Create your first playlist</h3><p>The songs you love, together.</p><a class="white-button" href="/signup">Create playlist</a></div><div class="guest-library"><h3>Find your next favorite</h3><p>Discover the creators behind the covers.</p><a class="outline" href="/?view=artists">Explore creators</a></div></div>${footer()}</aside><main id="main" class="main-pane" tabindex="-1">${content}<noscript><p class="noscript-note">You can browse Coverlane without JavaScript. Enable JavaScript to sign in and play music.</p></noscript></main><div class="bottom-dock"><footer class="signup-banner"><div><strong>Your next favorite is waiting.</strong><span>Preview a song, then sign up for full songs and your own playlists.</span></div><a class="white-button" href="/signup">Sign up for free</a></footer><nav class="mobile-nav"><a href="/">${icon('home')}<span>Home</span></a><a href="/search">${icon('search')}<span>Search</span></a><a href="/library">${icon('library')}<span>Library</span></a><a href="/profile">${icon('user')}<span>Profile</span></a></nav></div></div>`;
}
