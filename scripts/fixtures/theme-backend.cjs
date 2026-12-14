// Local-only backend double for the real app's theme UI tests. No network or credentials.
module.exports = function themeBackend(assets, saved) {
  const stamp = '2026-12-03T12:00:00Z';
  const artwork = {};
  const playlists = assets.artists.slice(0, 3).map((artist, index) => {
    const username = `theme-artist-${index}`;
    artwork[`${username}.jpg`] = artist.avatar;
    artwork[`${username}-cover.jpg`] = artist.cover;
    return { username, name: artist.name, avatar: `${username}.jpg`, createdAt: stamp, updatedAt: stamp, tracks: [
      { id: 'cover', title: artist.track, caption: 'Acoustic cover', duration: 180, audio: 'silent.mp3', artwork: `${username}-cover.jpg`, sourceUrl: '', publishedAt: stamp, likeCount: 5000, bytes: 0 },
    ] };
  });
  const songs = playlists.map(a => `${a.username}/cover`);
  const makeAccount = (number, step) => {
    const id = `00000000-0000-4000-8000-00000000000${number}`;
    const user = { id, aud: 'authenticated', role: 'authenticated', email: `theme-${number}@qa.invalid`, email_confirmed_at: stamp, created_at: stamp, user_metadata: { display_name: `Theme QA ${number}`, birthday: '2000-01-01', gender: 'Prefer not to say', terms_version: '2026-11-30' }, app_metadata: { provider: 'email', providers: ['email'] } };
    return { id, email: user.email, password: 'local-fixture-only', user, playlists: [], progress: { user_id: id, birthday: '2000-01-01', gender: 'Prefer not to say', marketing: false, terms_version: '2026-11-30', artists: playlists.map(p => p.username), sounds: ['acoustic'], notification_status: 'denied', step, playlist_draft: { name: 'Theme verification', tracks: songs }, first_playlist_id: null, completed_at: null } };
  };
  const accounts = saved || [makeAccount(1, 'playlist-songs'), makeAccount(2, 'theme')];
  const fixture = { accounts, unexpected: [], failNextSave: false };
  const prepare = (account, details = {}) => {
    if (!account.playlists.length) account.playlists.push({ id: `${account.id}-playlist`, name: details.name || account.progress.playlist_draft.name, track_ids: details.tracks || account.progress.playlist_draft.tracks, created_at: stamp });
    account.progress.first_playlist_id = account.playlists[0].id;
    return account.playlists[0].id;
  };
  fixture.respond = (input, method = 'GET', headers = {}, raw = '') => {
    const url = new URL(input), path = url.pathname;
    const body = typeof raw === 'string' && raw ? JSON.parse(raw) : raw || {};
    const token = headers.get?.('authorization') || headers.authorization || headers.Authorization || '';
    const account = accounts.find(a => token.includes(a.id));
    const reply = (data, status = 200) => ({ status, body: data });
    if (path.endsWith('/api/library')) return reply({ playlists, jobs: [], artwork: { expiresAt: Date.now() + 86400000, urls: artwork } });
    if (path.includes('/api/playback/')) return reply({ expiresAt: Date.now() + 86400000, urls: {} });
    if (path.endsWith('/auth/v1/token')) {
      const a = accounts.find(a => a.email === body.email || body.refresh_token === `refresh-${a.id}`);
      return a ? reply({ access_token: `local-${a.id}`, refresh_token: `refresh-${a.id}`, token_type: 'bearer', expires_in: 86400, expires_at: Math.floor(Date.now() / 1000) + 86400, user: a.user }) : reply({ message: 'Unknown local test account' }, 400);
    }
    if (path.endsWith('/auth/v1/logout')) return reply(null, 204);
    if (path.endsWith('/auth/v1/user') && account) return reply(account.user);
    if (account) {
      if (path.endsWith('/creator-console/me')) return reply({ creators: [], invitations: [] });
      if (path.endsWith('/cl_onboarding')) {
        if (method !== 'GET') Object.assign(account.progress, body);
        return reply(account.progress);
      }
      if (path.endsWith('/cl_profiles')) return reply({ display_name: account.user.user_metadata.display_name, bio: '' });
      if (path.endsWith('/cl_taste')) return reply(null);
      if (path.endsWith('/cl_listening_events')) return reply([]);
      if (path.endsWith('/mobile-account/session')) return reply(null);
      if (path.endsWith('/recommendations')) return reply({ songs: [] });
      if (path.endsWith('/cl_prepare_first_playlist')) {
        const id = prepare(account, body.details);
        account.progress.step = 'ready';
        return reply(id);
      }
      if (path.endsWith('/cl_complete_onboarding')) {
        if (fixture.failNextSave) { fixture.failNextSave = false; return reply({ message: 'Test save interruption. Please try again.' }, 400); }
        const playlistId = prepare(account);
        account.progress.completed_at = stamp; account.progress.step = 'complete';
        return reply({ ok: true, playlistId });
      }
      if (path.endsWith('/cl_listener_library')) return reply({ likes: [], follows: account.progress.artists, playlists: account.playlists });
    }
    fixture.unexpected.push(`${method} ${path}`);
    return reply({ message: `Unhandled local fixture: ${method} ${path}` }, 501);
  };
  return fixture;
};
