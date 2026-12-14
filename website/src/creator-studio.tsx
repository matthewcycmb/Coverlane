import { useEffect, useState, type FormEvent } from 'react';
import { AppLink, useApp } from './App';
import { errorText, supabase } from './client';
import { boot, type Creator } from './types';
import { Empty, Modal } from './components';
import { Icon } from './icons';
import './creator-studio.css';

type Access = { isAdmin: boolean; creators: { username: string; name: string }[] };
type StudioTrack = { id: string; title: string; artwork?: string; duration: number; likeCount: number | null; publication: { status: string } };
type PublicPlaylist = { id?: string; name: string; description?: string; cover?: string | null; trackIds: string[] };
type StudioProfile = Omit<Creator, 'tracks' | 'creatorPlaylists'> & { tracks: StudioTrack[]; creatorPlaylists: PublicPlaylist[]; artwork?: Record<string, string> };
type Grant = { username: string; email: string; claimed: boolean; createdAt: string };
export async function creatorRequest<T>(route: string, body?: unknown): Promise<T> {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('Sign in to continue.');
  const r = await fetch(`${boot.config.supabaseUrl}/functions/v1/creator-console/${route}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { Authorization: `Bearer ${session.access_token}`, apikey: boot.config.supabaseKey, 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(30000),
  });
  const data = await r.json();
  if (!r.ok) throw new Error(data.error || 'Could not save your changes. Please try again.');
  return data;
}
function useTask() {
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const run = async (work: () => Promise<void>) => {
    setBusy(true); setError('');
    try { await work(); } catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  };
  return { busy, error, run };
}
function ErrorMessage({ text }: { text: string }) { return text ? <p className="form-error" role="alert">{text}</p> : null; }
export function CreatorEntry() {
  const { user } = useApp(); const [access, setAccess] = useState<Access | null>(null);
  useEffect(() => { let live = true; if (user) creatorRequest<Access>('me').then(a => { if (live) setAccess(a); }).catch(() => {}); return () => { live = false; }; }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!user || !access || !access.creators.length && !access.isAdmin) return null;
  return <div className="creator-entry" data-private><AppLink className="outline" href="/creator">Creator studio</AppLink>{access.isAdmin && <AppLink className="outline" href="/creator/access">Manage creator access</AppLink>}</div>;
}
export function CreatorStudio({ username, accessPage = false }: { username?: string; accessPage?: boolean }) {
  const { user, go } = useApp();
  const [access, setAccess] = useState<Access | null>(null), [error, setError] = useState(''), [retry, setRetry] = useState(0);
  useEffect(() => { let live = true; if (user) creatorRequest<Access>('me').then(a => { if (live) { setAccess(a); setError(''); } }).catch(e => { if (live) setError(errorText(e)); }); return () => { live = false; }; }, [user?.id, retry]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!user) return <div className="page creator-studio" data-private><h1>Creator studio</h1><p>Sign in with the email that was granted access to your creator account.</p><button className="primary" onClick={() => go('/login')}>Log in</button></div>;
  return <div className="page creator-studio" data-private>
    <div className="studio-heading"><div><p className="eyebrow">COVERLANE FOR CREATORS</p><h1>{accessPage ? 'Creator access' : 'Creator studio'}</h1></div><AppLink className="outline" href="/profile">Your account</AppLink></div>
    {error ? <><ErrorMessage text={error} /><button className="outline" onClick={() => setRetry(n => n + 1)}>Retry</button></> : !access ? <p role="status">Loading creator access…</p>
      : accessPage ? access.isAdmin ? <AccessManager access={access} /> : <Empty title="Administrator access required" description="Only the Coverlane administrator can grant creator access." />
      : username ? access.creators.some(c => c.username === username) ? <StudioEditor key={username} username={username} /> : <Empty title="No access to this creator" description="Use the email that was granted access, or ask the Coverlane administrator to add your account." />
      : <>{access.isAdmin && <AppLink className="primary studio-access-link" href="/creator/access">Manage creator access</AppLink>}<p>Choose the creator account you want to manage.</p><div className="studio-creator-grid">{access.creators.map(c => <AppLink className="studio-creator-card" href={`/creator/${c.username}`} key={c.username}><strong>{c.name}</strong><span>@{c.username}</span><span>Edit profile and playlists →</span></AppLink>)}</div>{!access.creators.length && <Empty title="No creator accounts assigned yet" description="Ask Coverlane to grant access to the email you used to sign in." />}</>}
  </div>;
}
function AccessManager({ access }: { access: Access }) {
  const { notify } = useApp(); const [grants, setGrants] = useState<Grant[] | null>(null), [username, setUsername] = useState(access.creators[0]?.username || ''), [email, setEmail] = useState(''), [revoke, setRevoke] = useState<Grant | null>(null);
  const task = useTask();
  const refresh = async () => setGrants((await creatorRequest<{ grants: Grant[] }>('grants')).grants);
  useEffect(() => { void task.run(refresh); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const submit = (e: FormEvent) => { e.preventDefault(); void task.run(async () => { await creatorRequest('grants', { action: 'grant', username, email }); setEmail(''); await refresh(); notify('Creator access granted'); }); };
  return <>
    <p>Grant a verified artist access using the email they use for Coverlane. You can grant access before they sign up.</p>
    <form onSubmit={submit} className="studio-panel"><fieldset disabled={task.busy}><legend>Grant access</legend><label>Creator<select value={username} onChange={e => setUsername(e.target.value)} required>{access.creators.map(c => <option key={c.username} value={c.username}>{c.name} (@{c.username})</option>)}</select></label><label>Account email<input type="email" autoComplete="off" required maxLength={254} placeholder="artist@gmail.com" value={email} onChange={e => setEmail(e.target.value)} /></label><p className="muted">This account will be able to edit this creator’s profile, images, songs, and public playlists.</p><button className="primary" disabled={!username}>{task.busy ? 'Saving…' : 'Grant access'}</button></fieldset></form>
    <ErrorMessage text={task.error} /><h2>Assigned access</h2>
    {grants === null ? <button className="outline" disabled={task.busy} onClick={() => void task.run(refresh)}>Reload access</button> : grants.length ? <ul className="studio-grants">{grants.map(g => <li key={g.username + g.email}><div><strong>{g.email}</strong><span>@{g.username} · {g.claimed ? 'Active' : 'Awaiting verified signup'}</span></div><button className="outline" disabled={task.busy} onClick={() => setRevoke(g)}>Revoke access</button></li>)}</ul> : <p className="muted">No email grants yet.</p>}
    {revoke && <Modal title="Revoke creator access" onClose={() => { if (!task.busy) setRevoke(null); }}><h2>Revoke creator access?</h2><p>{revoke.email} will lose editing access to @{revoke.username}. Their listener account and the creator’s public content will remain.</p><ErrorMessage text={task.error} /><button className="danger-button" disabled={task.busy} onClick={() => void task.run(async () => { await creatorRequest('grants', { action: 'revoke', username: revoke.username, email: revoke.email }); setRevoke(null); await refresh(); notify('Creator access revoked'); })}>Confirm revoke</button></Modal>}
  </>;
}
function StudioEditor({ username }: { username: string }) {
  const { refreshCatalog, notify } = useApp(); const [profile, setProfile] = useState<StudioProfile | null>(null), [tab, setTab] = useState('Profile'), [query, setQuery] = useState(''), [track, setTrack] = useState<StudioTrack | null>(null), [playlist, setPlaylist] = useState<PublicPlaylist | null>(null);
  const task = useTask(); const base = `creators/${username}/`;
  const load = async () => { const r = await creatorRequest<{ profile: StudioProfile; artwork: Record<string, string> }>(base + 'me'); setProfile({ ...r.profile, artwork: r.artwork }); };
  useEffect(() => { void task.run(load); }, [username]); // eslint-disable-line react-hooks/exhaustive-deps
  const saved = async (p: StudioProfile) => { setProfile(p); notify('Changes saved'); await refreshCatalog(); };
  if (!profile) return <><ErrorMessage text={task.error} />{task.error ? <button className="outline" onClick={() => void task.run(load)}>Retry</button> : <p role="status">Loading your creator account…</p>}</>;
  return <>
    <div className="studio-subheading"><AppLink href="/creator">← Your creators</AppLink><AppLink className="outline" href={`/artist/${username}/`}>View public profile</AppLink></div><h2>{profile.name} <span className="muted">@{username}</span></h2>
    <div className="studio-tabs" role="tablist" aria-label="Creator editor">{['Profile', 'Songs', 'Playlists'].map(t => <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}>{t}</button>)}</div>
    {tab === 'Profile' && <CreatorProfileForm key={profile.name + profile.biography + profile.avatar + profile.banner + profile.playlistName + profile.playlistCover} profile={profile} base={base} saved={saved} />}
    {tab === 'Songs' && <section><h3>Your songs</h3><input className="studio-search" aria-label="Find your songs" placeholder="Find a song" value={query} onChange={e => setQuery(e.target.value)} /><div className="studio-song-list">{profile.tracks.filter(t => t.publication?.status !== 'deleted' && t.title.toLowerCase().includes(query.toLowerCase())).map(t => <div key={t.id} className="studio-song"><StudioImage file={t.artwork} urls={profile.artwork} /><div><strong>{t.title}</strong><small>{t.publication?.status || 'pending'}</small></div><button className="outline" aria-label={`Edit ${t.title}`} onClick={() => setTrack(t)}>Edit</button></div>)}</div></section>}
    {tab === 'Playlists' && <section><div className="studio-subheading"><h3>Public playlists</h3><button className="primary" onClick={() => setPlaylist({ name: '', description: '', trackIds: [] })}>Create playlist</button></div><p className="muted">Your main playlist includes your published songs. Edit its name and cover in Profile.</p>{profile.creatorPlaylists.map(p => <div className="studio-song" key={p.id}><StudioImage file={p.cover || profile.tracks.find(t => t.id === p.trackIds[0])?.artwork} urls={profile.artwork} /><div><strong>{p.name}</strong><small>{p.trackIds.length} songs</small></div><button className="outline" aria-label={`Edit playlist ${p.name}`} onClick={() => setPlaylist(p)}>Edit</button></div>)}</section>}
    {track && <TrackEditor track={track} profile={profile} base={base} close={() => setTrack(null)} saved={saved} />}
    {playlist && <PlaylistEditor playlist={playlist} profile={profile} base={base} close={() => setPlaylist(null)} saved={saved} />}
  </>;
}
function StudioImage({ file, urls }: { file?: string | null; urls?: Record<string, string> }) { return <img className="studio-image" src={file && urls?.[file] || '/assets/coverlane-mark-v2.png'} alt="" />; }
async function uploadImage(base: string, file: File) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 20 * 1024 * 1024) throw new Error('Choose a JPG, PNG, or WebP image under 20 MB.');
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = url; await img.decode();
    const ratio = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas'); canvas.width = Math.max(1, Math.round(img.naturalWidth * ratio)); canvas.height = Math.max(1, Math.round(img.naturalHeight * ratio));
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
    const base64 = canvas.toDataURL('image/jpeg', 0.88).split(',')[1];
    const result = await creatorRequest<{ file: string }>(base + 'photo', { base64 });
    return result.file;
  } finally { URL.revokeObjectURL(url); }
}
function ImageField({ label, current, urls, onChange }: { label: string; current?: string | null; urls?: Record<string, string>; onChange: (f?: File) => void }) {
  const [preview, setPreview] = useState('');
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  return <label className="studio-image-field">{label}<>{preview || current && urls?.[current] ? <img src={preview || urls![current!]} alt={`${label} preview`} /> : <span className="studio-image-placeholder" aria-hidden="true"><Icon name={label === "Profile photo" ? "user" : "music"} /></span>}</><input aria-label={label} type="file" accept="image/jpeg,image/png,image/webp" onChange={e => { const f = e.target.files?.[0]; onChange(f); setPreview(f ? URL.createObjectURL(f) : ''); }} /></label>;
}
function CreatorProfileForm({ profile, base, saved }: { profile: StudioProfile; base: string; saved: (p: StudioProfile) => Promise<void> }) {
  const [name, setName] = useState(profile.name), [bio, setBio] = useState(profile.biography || ''), [playlistName, setPlaylistName] = useState(profile.playlistName || `${profile.name}'s playlist`), [files, setFiles] = useState<Record<string, File | undefined>>({}), [clear, setClear] = useState<Record<string, boolean>>({}); const task = useTask();
  const submit = (e: FormEvent) => { e.preventDefault(); void task.run(async () => { const photos: Record<string, string | null> = {}; for (const key of ['avatar', 'banner', 'playlistCover']) { if (files[key]) photos[key] = await uploadImage(base, files[key]!); else if (clear[key]) photos[key] = null; } await saved(await creatorRequest<StudioProfile>(base + 'profile', { name, biography: bio, playlistName, ...photos })); }); };
  return <form className="studio-panel" onSubmit={submit}><fieldset disabled={task.busy}><legend>Profile details</legend><label>Creator name<input required maxLength={60} value={name} onChange={e => setName(e.target.value)} /></label><label>Bio<textarea aria-label="Bio" rows={5} maxLength={300} value={bio} onChange={e => setBio(e.target.value)} /></label><label>Main playlist name<input required maxLength={100} value={playlistName} onChange={e => setPlaylistName(e.target.value)} /></label><div className="studio-images">{(['avatar', 'banner', 'playlistCover'] as const).map(key => <div key={key}><ImageField label={key === 'avatar' ? 'Profile photo' : key === 'banner' ? 'Banner' : 'Main playlist cover'} current={clear[key] ? null : profile[key]} urls={profile.artwork} onChange={f => { setFiles(old => ({ ...old, [key]: f })); setClear(old => ({ ...old, [key]: false })); }} /><label className="studio-check"><input type="checkbox" checked={!!clear[key]} disabled={!!files[key]} onChange={e => setClear(old => ({ ...old, [key]: e.target.checked }))} />Remove current image</label></div>)}</div><ErrorMessage text={task.error} /><button className="primary">{task.busy ? 'Saving…' : 'Save profile'}</button></fieldset></form>;
}
function TrackEditor({ track, profile, base, close, saved }: { track: StudioTrack; profile: StudioProfile; base: string; close: () => void; saved: (p: StudioProfile) => Promise<void> }) {
  const [title, setTitle] = useState(track.title), [status, setStatus] = useState(track.publication?.status || 'pending'), [file, setFile] = useState<File>(), [removing, setRemoving] = useState(false); const task = useTask();
  const submit = (e: FormEvent) => { e.preventDefault(); void task.run(async () => {
    let p = await creatorRequest<StudioProfile>(base + 'track-details', { trackId: track.id, title, ...(file ? { artwork: await uploadImage(base, file) } : {}) });
    if (status !== track.publication?.status) p = await creatorRequest<StudioProfile>(base + 'tracks', { trackId: track.id, status });
    await saved(p); close();
  }); };
  return <Modal title="Edit song" onClose={() => { if (!task.busy) close(); }}><h2>Edit song</h2><form onSubmit={submit}><fieldset disabled={task.busy}><label>Song name<input required maxLength={200} value={title} onChange={e => setTitle(e.target.value)} /></label><ImageField label="Song artwork" current={track.artwork} urls={profile.artwork} onChange={setFile} /><label>Visibility<select value={status} onChange={e => setStatus(e.target.value)}><option value="published">Published</option><option value="hidden">Hidden</option><option value="pending">In review</option></select></label><p className="muted">Published songs must meet Coverlane’s existing import requirements.</p><ErrorMessage text={task.error} /><button className="primary">{task.busy ? 'Saving…' : 'Save song'}</button><button type="button" className="danger-button" onClick={() => setRemoving(true)}>Remove song</button>{removing && <div role="alert"><p>Remove this song from Coverlane? Instagram is unchanged. Future imports won’t restore it.</p><button type="button" className="danger-button" onClick={() => void task.run(async () => { await saved(await creatorRequest<StudioProfile>(base + 'tracks', { trackId: track.id, status: 'deleted' })); close(); })}>Confirm remove song</button></div>}</fieldset></form></Modal>;
}
function PlaylistEditor({ playlist, profile, base, close, saved }: { playlist: PublicPlaylist; profile: StudioProfile; base: string; close: () => void; saved: (p: StudioProfile) => Promise<void> }) {
  const [name, setName] = useState(playlist.name), [description, setDescription] = useState(playlist.description || ''), [ids, setIds] = useState(playlist.trackIds), [file, setFile] = useState<File>(), [query, setQuery] = useState(''), [removing, setRemoving] = useState(false); const task = useTask();
  const eligible = profile.tracks.filter(t => t.publication?.status === 'published' && t.duration >= 20 && (profile.username === '_bloodydrums_' || (t.likeCount ?? 0) >= 1000));
  const move = (index: number, delta: number) => setIds(old => { const next = [...old]; [next[index], next[index + delta]] = [next[index + delta], next[index]]; return next; });
  const submit = (e: FormEvent) => { e.preventDefault(); void task.run(async () => { await saved(await creatorRequest<StudioProfile>(base + 'playlists', { id: playlist.id, name, description, trackIds: ids, ...(file ? { cover: await uploadImage(base, file) } : {}) })); close(); }); };
  return <Modal title={playlist.id ? 'Edit public playlist' : 'Create public playlist'} onClose={() => { if (!task.busy) close(); }}><h2>{playlist.id ? 'Edit public playlist' : 'Create public playlist'}</h2><form onSubmit={submit}><fieldset disabled={task.busy}><label>Playlist name<input required maxLength={100} value={name} onChange={e => setName(e.target.value)} /></label><label>Description<textarea aria-label="Description" maxLength={500} value={description} onChange={e => setDescription(e.target.value)} /></label><ImageField label="Playlist cover" current={playlist.cover} urls={profile.artwork} onChange={setFile} /><h3>Song order</h3><ol className="studio-order">{ids.map((id, index) => <li key={id}><span>{profile.tracks.find(t => t.id === id)?.title || 'Unavailable song'}</span><button type="button" aria-label={`Move song ${index + 1} up`} disabled={index === 0} onClick={() => move(index, -1)}>↑</button><button type="button" aria-label={`Move song ${index + 1} down`} disabled={index === ids.length - 1} onClick={() => move(index, 1)}>↓</button><button type="button" aria-label={`Remove song ${index + 1} from playlist`} onClick={() => setIds(old => old.filter(x => x !== id))}><Icon name="close" size={16} /></button></li>)}</ol><label>Find songs<input value={query} onChange={e => setQuery(e.target.value)} placeholder="Choose from your published songs" /></label><div className="studio-song-picker">{eligible.filter(t => t.title.toLowerCase().includes(query.toLowerCase())).map(t => <label className="studio-check" key={t.id}><input type="checkbox" checked={ids.includes(t.id)} onChange={e => setIds(old => e.target.checked ? [...old, t.id] : old.filter(id => id !== t.id))} />{t.title}</label>)}</div><ErrorMessage text={task.error} /><button className="primary">{task.busy ? 'Saving…' : 'Save playlist'}</button>{playlist.id && <button type="button" className="danger-button" onClick={() => setRemoving(true)}>Delete playlist</button>}{removing && <div role="alert"><p>Delete this playlist? Its songs will stay on your creator account.</p><button type="button" className="danger-button" onClick={() => void task.run(async () => { await saved(await creatorRequest<StudioProfile>(base + 'playlists', { id: playlist.id, remove: true })); close(); })}>Confirm delete playlist</button></div>}</fieldset></form></Modal>;
}
