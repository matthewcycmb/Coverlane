export const MINIMUM_REEL_LIKES = 1_000;
export const MINIMUM_TRACK_SECONDS = 20;
// Matthew requested full public music catalogs for these canonical creators
// (loo_pp10/Jayden on Dec 6; Wyatt on Dec 13).
export const importsAllReels = username => username === 'loo_pp10' || username === 'jaydenspiano' || username === 'wyattsvay';
const hasAllReelsPolicy = track => importsAllReels(track.creatorUsername) && track.importPolicy === 'all-reels';
export const isCreatorUpload = track => track.source === 'upload' && typeof track.creatorUsername === 'string'
  && /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(track.uploadId || '')
  && track.id === `upload-${track.uploadId.replaceAll('-', '')}`;
export const meetsDurationMinimum = track => Number.isFinite(track.duration) && (isCreatorUpload(track)
  ? track.duration > 0 && track.duration <= 600 : hasAllReelsPolicy(track)
  ? track.duration > 0 && track.duration <= 14400 : track.duration >= MINIMUM_TRACK_SECONDS);
export const meetsLikeMinimum = track => Number.isSafeInteger(track.likeCount) && track.likeCount >= MINIMUM_REEL_LIKES;
// Matthew's explicit exception applies to this account only, never a client flag
// on an unrelated creator. Canonical catalogs attach these fields server-side.
export const usesViewRanking = track => track.creatorUsername === '_bloodydrums_' && track.rankingMetric === 'views';
export const engagementCount = track => (usesViewRanking(track) ? track.viewCount : track.likeCount) ?? -1;
export const meetsEngagementMinimum = track => isCreatorUpload(track) || hasAllReelsPolicy(track) || usesViewRanking(track) || meetsLikeMinimum(track);
export const withCreatorPolicy = (track, username) => track.source === 'upload'
  ? { ...track, source: track.creatorUsername === username ? track.source : undefined, rankingMetric: undefined, importPolicy: undefined }
  : importsAllReels(username)
  ? { ...track, creatorUsername: username, rankingMetric: undefined, importPolicy: 'all-reels' }
  : username === '_bloodydrums_'
    ? { ...track, creatorUsername: username, rankingMetric: 'views', importPolicy: undefined }
    : track.rankingMetric || track.importPolicy || track.creatorUsername && track.creatorUsername !== username
      ? { ...track, creatorUsername: username, rankingMetric: undefined, importPolicy: undefined } : track;
export const meetsImportMinimum = track => meetsEngagementMinimum(track) && meetsDurationMinimum(track);
export const publicTrack = track => meetsImportMinimum(track) && track.publication?.status === 'published';
export function publicCreatorPlaylists(profile, tracks) {
  const available = new Set(tracks.map(t => t.id));
  return (profile.creatorPlaylists || []).map(p => ({ ...p, trackIds: p.trackIds.filter(id => available.has(id)) }));
}
const invalid = (message, status = 400) => Object.assign(new Error(message), { status });
export function prepareCreatorPlaylist(profile, body, newId) {
  const existing = (profile.creatorPlaylists || []).find(p => p.id === body.id);
  if (body.id && !existing) throw invalid('Playlist not found in your profile.', 404);
  if (body.remove === true) {
    if (!existing) throw invalid('Choose a playlist to delete.');
    return { id: existing.id, remove: true };
  }
  if (typeof body.name !== 'string' || !body.name.trim() || body.name.trim().length > 100) throw invalid('Use a playlist name between 1 and 100 characters.');
  if (!Array.isArray(body.trackIds) || body.trackIds.length > 1000 || body.trackIds.some(id => typeof id !== 'string')) throw invalid('Choose songs for your playlist.');
  const allowed = new Set(profile.tracks.filter(t => publicTrack(withCreatorPolicy(t, profile.username))).map(t => t.id));
  if (body.trackIds.some(id => !allowed.has(id))) throw invalid(importsAllReels(profile.username)
    ? 'Choose published songs from your own profile with playable audio.'
    : profile.username === '_bloodydrums_'
    ? 'Choose published songs from your own profile with at least 20 seconds of audio.'
    : 'Choose published songs from your own profile with at least 1,000 likes and 20 seconds of audio.');
  if (!existing && (profile.creatorPlaylists || []).length >= 50) throw invalid('Your profile can have up to 50 playlists.');
  if (body.description !== undefined && (typeof body.description !== 'string' || body.description.length > 500)) throw invalid('Keep the description under 500 characters.');
  if (body.cover !== undefined && body.cover !== null && (typeof body.cover !== 'string' || !/^[\w.-]+\.(jpg|png|webp)$/.test(body.cover) || (body.cover !== existing?.cover && !body.cover.startsWith(`owner-${profile.username}-`)))) throw invalid('Choose a cover uploaded to your own profile.');
  const details = { description: body.description ?? existing?.description ?? '', cover: body.cover === undefined ? existing?.cover ?? null : body.cover };
  const now = new Date().toISOString();
  return { ...details, id: existing?.id || newId, name: body.name.trim(), trackIds: [...new Set(body.trackIds)], createdAt: existing?.createdAt || now, updatedAt: now };
}
export function applyCreatorPlaylist(profile, entry) {
  const list = profile.creatorPlaylists || [];
  if (entry.remove) return list.filter(p => p.id !== entry.id);
  return list.some(p => p.id === entry.id) ? list.map(p => p.id === entry.id ? entry : p) : [...list, entry];
}
