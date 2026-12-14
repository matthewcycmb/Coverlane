// Resumable operator repair: inspect only MP4 headers, normalize incompatible
// videos, then compare-and-swap just their catalog reference. Originals remain.
import { readFileSync, writeFileSync, renameSync, mkdirSync, existsSync, statSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { CloudMedia } from '../server/cloud-media.mjs';
import { retainVideo, run } from '../server/media.mjs';
import { videoContainerInfo } from '../server/video-container.mjs';

const root = '.data/video-repairs', ledgerFile = `${root}/ledger.json`;
mkdirSync(`${root}/work`, { recursive: true });
const ledger = existsSync(ledgerFile) ? JSON.parse(readFileSync(ledgerFile)) : { files: {} };
const cloud = new CloudMedia('.data');
async function request(route, options = {}) {
  for (let attempt = 0; ; attempt++) {
    try {
      const response = await cloud.request(route, { ...options, signal: options.signal || AbortSignal.timeout(120000) });
      if (response.status === 429 || response.status >= 500) {
        await response.body?.cancel();
        throw new Error(`Temporary storage response ${response.status}`);
      }
      return response;
    } catch (error) {
      if (attempt >= 2 || options.signal?.aborted) throw error;
      // GETs and insert-only uploads are safe to retry; a duplicate upload is
      // accepted later only when its stored bytes match the intended content.
      await delay(500 * 2 ** attempt);
    }
  }
}
const hardware = process.argv.includes('--hardware');
if (hardware && process.platform !== 'darwin') throw new Error('Hardware repair requires macOS VideoToolbox');
let stopping = false;
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => { stopping = true; });
const quoted = value => "'" + String(value).replaceAll("'", "''") + "'";
const save = () => { writeFileSync(`${ledgerFile}.tmp`, JSON.stringify(ledger), { mode: 0o600 }); renameSync(`${ledgerFile}.tmp`, ledgerFile); };
function sql(query) {
  const result = spawnSync('psql', [readFileSync('supabase/.temp/pooler-url', 'utf8').trim(), '-X', '-q', '-tA', '-v', 'ON_ERROR_STOP=1'], {
    input: `set statement_timeout='30s'; set lock_timeout='2s';\n${query}`, encoding: 'utf8', timeout: 45000, maxBuffer: 20 * 1024 ** 2,
    env: { ...process.env, PGPASSWORD: readFileSync('.data/private/songify-supabase-database-password', 'utf8').trim(), PGSSLMODE: 'require', PGCONNECT_TIMEOUT: '10' },
  });
  if (result.status) throw new Error(result.stderr || 'Catalog request failed');
  return result.stdout.trim();
}
const creator = process.argv.find(arg => arg.startsWith('--creator='))?.split('=')[1];
const tracks = JSON.parse(sql(`select coalesce(jsonb_agg(jsonb_build_object('username',c.username,'id',t->>'id','video',t->>'video')),'[]') from public.sf_creators c cross join lateral jsonb_array_elements(c.data->'tracks') t where not c.deleting and t->>'video' is not null ${creator ? `and c.username=${quoted(creator)}` : ''};`));
// ffprobe reads the stsd/avcC metadata from moov without downloading mdat.
async function inspect(file) {
  const temp = `${root}/work/${file}.header`;
  try {
    for (const size of [32768, 131072, 524288]) {
      const response = await request(cloud.object(file), { headers: { Range: `bytes=0-${size - 1}` }, signal: AbortSignal.timeout(20000) });
      if (response.status !== 206) { await response.body?.cancel(); throw new Error(`Range request returned ${response.status}`); }
      const header = Buffer.from(await response.arrayBuffer());
      const container = videoContainerInfo(header);
      if (container) return container;
      writeFileSync(temp, header);
      try {
        const data = JSON.parse(await run('ffprobe', ['-v', 'quiet', '-select_streams', 'v:0', '-show_entries', 'stream=codec_name,profile,pix_fmt,width,height', '-of', 'json', temp]));
        const video = data.streams?.[0];
        if (video?.codec_name && video.width > 0) {
          // Truncating before mdat can omit ffprobe's pixel-format output.
          // avcC still identifies 8-bit Baseline/Main/High without frame data.
          const avcC = header.indexOf('avcC');
          const avcProfile = avcC >= 4 && header[avcC + 4] === 1 ? header[avcC + 5] : undefined;
          const compatible = video.codec_name === 'h264' && (['yuv420p', 'yuvj420p'].includes(video.pix_fmt) || [66, 77, 100].includes(avcProfile));
          return { ...video, avcProfile, compatible };
        }
      } catch { /* A larger moov box may need another bounded range. */ }
    }
    throw new Error('Video metadata exceeds header audit limit');
  } finally { rmSync(temp, { force: true }); }
}
async function repair(track) {
  const record = ledger.files[track.video];
  if (record.repaired) return;
  if (!/^[\w.]+$/.test(track.username) || !/^[\w-]+$/.test(track.id)) throw new Error('Invalid repair identifier');
  const directory = `${root}/work/${track.username}-${track.id}`;
  mkdirSync(directory, { recursive: true });
  try {
    const source = path.join(directory, 'source.mp4');
    const response = await request(cloud.object(track.video));
    if (!response.ok || Number(response.headers.get('content-length')) > 50 * 1024 ** 2) { await response.body?.cancel(); throw new Error('Cannot download repair source'); }
    writeFileSync(source, Buffer.from(await response.arrayBuffer()));
    const original = JSON.parse(await run('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', source]));
    const originalVideo = original.streams.find(s => s.codec_type === 'video');
    let name, uploaded = false;
    if (process.argv.includes('--reuse-uploaded')) {
      // Recover an interrupted upload/catalog update without overwriting the
      // immutable URL. Verify the existing file against the original content.
      const candidate = `${track.username}-${track.id}-playback-v2.mp4`;
      const existing = await request(cloud.object(candidate));
      if (existing.ok && Number(existing.headers.get('content-length')) <= 50 * 1024 ** 2) {
        const candidatePath = path.join(directory, candidate);
        writeFileSync(candidatePath, Buffer.from(await existing.arrayBuffer()));
        const similarity = spawnSync('ffmpeg', ['-v', 'info', '-nostdin', '-threads', '2', '-i', source,
          '-threads', '2', '-i', candidatePath, '-filter_complex_threads', '2', '-lavfi',
          '[0:v]fps=1,scale=160:160[a];[1:v]fps=1,scale=160:160[b];[a][b]ssim=shortest=1',
          '-an', '-f', 'null', '-'], { encoding: 'utf8', timeout: 300000, maxBuffer: 2 * 1024 ** 2 });
        const score = Number(similarity.stderr?.match(/All:([0-9.]+)/)?.[1]);
        if (similarity.status || !(score >= 0.98)) throw new Error('Existing upload does not match the original video');
        record.recoveredSimilarity = score;
        name = candidate; uploaded = true;
      } else await existing.body?.cancel();
    }
    if (!name && hardware && originalVideo?.codec_name !== 'h264') {
      name = `${track.username}-${track.id}-playback-v2.mp4`;
      // Optional local backfill acceleration; cloud imports retain libx264.
      // q=65 measured SSIM 0.9943 against a real 1080x1920/60fps VP9 source.
      await run('ffmpeg', ['-v', 'error', '-nostdin', '-y', '-threads', '2', '-i', source,
        '-map', '0:v:0', '-an', '-c:v', 'h264_videotoolbox', '-q:v', '65', '-pix_fmt', 'yuv420p',
        '-profile:v', 'high', '-vf', 'pad=ceil(iw/2)*2:ceil(ih/2)*2,setsar=1', '-g', '60',
        '-movflags', '+faststart', path.join(directory, name)], undefined, { timeoutMs: 600000 });
    } else if (!name) name = await retainVideo({ artist: { username: track.username }, code: track.id }, directory, undefined, source);
    if (name === track.video) { record.compatible = true; delete record.repairError; save(); return; }
    const output = path.join(directory, name);
    let encoder = uploaded ? 'verified-existing' : hardware ? 'videotoolbox-q65' : 'libx264-crf18';
    if (hardware && !uploaded && statSync(output).size > 50 * 1024 ** 2) {
      // The hardware encoder can exceed Storage's object limit on long clips.
      // Try the more efficient software encoder before sacrificing resolution.
      await retainVideo({ artist: { username: track.username }, code: track.id }, directory, undefined, source);
      encoder = 'libx264-crf18';
    }
    const bytes = readFileSync(output);
    const repaired = JSON.parse(await run('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', output]));
    if (repaired.streams.length !== 1 || repaired.streams[0].codec_name !== 'h264' || !['yuv420p', 'yuvj420p'].includes(repaired.streams[0].pix_fmt) || !(Number(repaired.format.duration) > 0) || bytes.length > 50 * 1024 ** 2) throw new Error(`Invalid repaired video: ${bytes.length} bytes, ${repaired.streams[0]?.codec_name}/${repaired.streams[0]?.pix_fmt}`);
    if (!originalVideo || Math.abs(Number(repaired.format.duration) - Number(original.format.duration)) > 0.15 ||
      repaired.streams[0].width !== Math.ceil(originalVideo.width / 2) * 2 || repaired.streams[0].height !== Math.ceil(originalVideo.height / 2) * 2 ||
      repaired.streams[0].avg_frame_rate !== originalVideo.avg_frame_rate) throw new Error('Repair must preserve resolution, duration and frame rate');
    if (!uploaded) {
      const upload = await request(`/storage/v1/object/songify-media/${encodeURIComponent(name)}`, { method: 'POST', headers: { 'Content-Type': 'video/mp4', 'x-upsert': 'false' }, body: bytes });
      if (!upload.ok) {
        await upload.body?.cancel();
        // A retry may encounter the identical completed upload.
        const previous = await request(cloud.object(name));
        if (!previous.ok || !Buffer.from(await previous.arrayBuffer()).equals(bytes)) throw new Error('Existing repair differs; original reference retained');
      } else await upload.body?.cancel();
    }
    const changed = sql(`with changed as (update public.sf_creators c set data=jsonb_set(c.data,'{tracks}',(select jsonb_agg(case when t->>'id'=${quoted(track.id)} and t->>'video'=${quoted(track.video)} then jsonb_set(t,'{video}',to_jsonb(${quoted(name)}::text)) else t end order by n) from jsonb_array_elements(c.data->'tracks') with ordinality a(t,n))) where c.username=${quoted(track.username)} and not c.deleting and exists(select 1 from jsonb_array_elements(c.data->'tracks') t where t->>'id'=${quoted(track.id)} and t->>'video'=${quoted(track.video)}) returning 1) select count(*) from changed;`);
    const localPath = '.data/library.json';
    const local = JSON.parse(readFileSync(localPath));
    const localTrack = local.playlists?.[track.username]?.tracks?.find(t => t.id === track.id && t.video === track.video);
    if (localTrack) {
      // No importer may be running during this operator repair. Read the latest
      // snapshot for every edit, and retain every other field and publication rule.
      localTrack.video = name;
      writeFileSync(localPath + '.video-repair.tmp', JSON.stringify(local, null, 2), { mode: 0o600 });
      renameSync(localPath + '.video-repair.tmp', localPath);
    }
    const info = statSync(output), signature = `${info.size}:${info.mtimeMs}`;
    for (const file of ['.data/private/publish-state.json', '.data/private/media-archive.json']) {
      const state = JSON.parse(readFileSync(file)); state.files[name] = signature;
      writeFileSync(file + '.video-repair.tmp', JSON.stringify(state), { mode: 0o600 }); renameSync(file + '.video-repair.tmp', file);
    }
    record.repaired = { file: name, bytes: bytes.length, changed: Number(changed), encoder, at: new Date().toISOString() };
    delete record.repairError;
    save(); console.log(`Repaired ${track.username}/${track.id} (${repaired.streams[0].width}x${repaired.streams[0].height})`);
  } catch (error) { record.repairError = error.message; save(); console.error(`Repair incomplete: ${track.username}/${track.id}: ${error.message}`); }
  finally { rmSync(directory, { recursive: true, force: true }); }
}
let auditing = true;
const attempted = new Set();
const repairs = process.argv.includes('--apply') ? Array.from({ length: 3 }, async () => {
  while (!stopping) {
    const track = tracks.find(t => ledger.files[t.video]?.compatible === false && !ledger.files[t.video].repaired && !attempted.has(t.video));
    if (!track) { if (!auditing) break; await delay(500); continue; }
    attempted.add(track.video);
    await repair(track);
  }
}) : [];
let cursor = 0, checked = 0;
const unique = [...new Set(tracks.map(t => t.video))];
const audit = Promise.all(Array.from({ length: 6 }, async () => {
  while (!stopping && cursor < unique.length) {
    const file = unique[cursor++];
    if (ledger.files[file]?.codec_name && !(ledger.files[file].codec_name === 'h264' && !ledger.files[file].pix_fmt && !ledger.files[file].avcProfile)) continue;
    try { ledger.files[file] = { ...await inspect(file), checkedAt: new Date().toISOString() }; }
    catch (error) { ledger.files[file] = { error: error.message }; }
    checked++;
    if (checked % 100 === 0) { save(); console.log(`Audited ${cursor}/${unique.length} video headers`); }
  }
}));
await audit; auditing = false;
await Promise.all(repairs);
save();
const incompatible = tracks.filter(t => ledger.files[t.video]?.compatible === false);
console.log(JSON.stringify({ videos: unique.length, incompatible: incompatible.length, unknown: unique.filter(f => !ledger.files[f]?.codec_name).length }));
console.log(JSON.stringify({ repaired: Object.values(ledger.files).filter(v => v.repaired).length, failures: Object.values(ledger.files).filter(v => v.compatible === false && !v.repaired).length }));
