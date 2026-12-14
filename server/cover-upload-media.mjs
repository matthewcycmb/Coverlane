import { run } from './media.mjs';
import { artworkColor } from './colors.mjs';
import { stat, open } from 'node:fs/promises';
import path from 'node:path';

const inputOptions = ['-protocol_whitelist', 'file,pipe', '-threads', '2'];
const invalid = message => Object.assign(new Error(message), { permanent: true });
// Reuse the existing FFmpeg runner/color pipeline, with stricter phone-upload
// limits, local-only input protocols and mandatory video, audio and artwork.
export async function processCoverUpload(job, directory, signal) {
  const input = path.join(directory, 'video');
  const image = path.join(directory, 'image');
  const signature = async file => { const handle = await open(file); try { const data = Buffer.alloc(16); await handle.read(data,0,16,0); return data; } finally { await handle.close(); } };
  const [vh, ih] = await Promise.all([signature(input), signature(image)]);
  if (vh.toString('ascii',4,8) !== 'ftyp' && vh.readUInt32BE(0) !== 0x1a45dfa3) throw invalid('Choose an MP4, MOV or WebM video.');
  if (!(ih[0]===255 && ih[1]===216 && ih[2]===255) && ih.toString('hex',0,8)!=='89504e470d0a1a0a' && !(ih.toString('ascii',0,4)==='RIFF' && ih.toString('ascii',8,12)==='WEBP')) throw invalid('Choose a JPEG, PNG or WebP cover image.');
  const imageInfo = JSON.parse(await run('ffprobe', ['-v','error',...inputOptions,'-show_entries','stream=width,height','-of','json',image], signal));
  if (!imageInfo.streams?.[0] || imageInfo.streams[0].width*imageInfo.streams[0].height>25000000) throw invalid('Choose a cover image no larger than 25 megapixels.');
  const info = JSON.parse(await run('ffprobe', ['-v', 'error', ...inputOptions, '-show_entries', 'format=duration,format_name:stream=codec_type,codec_name,width,height,pix_fmt,color_transfer:stream_side_data=rotation', '-of', 'json', input], signal));
  const video = info.streams?.find(s => s.codec_type === 'video');
  if (!video || !info.streams?.some(s => s.codec_type === 'audio')) throw invalid('Choose a video with an audio track.');
  const duration = Number(info.format?.duration);
  if (!Number.isFinite(duration) || duration <= 0 || duration > 600) throw invalid('Choose a video up to 10 minutes long.');
  if (!/mov|mp4|matroska|webm/.test(info.format?.format_name || '') || video.width * video.height > 3840 * 2160) throw invalid('Choose an MP4, MOV or WebM video up to 4K.');
  const base = `${job.username}-upload-${job.id.replaceAll('-', '')}`;
  const audio = `${base}.m4a`, retained = `${base}.mp4`, artwork = `${base}.jpg`;
  const command = ['-v', 'error', '-nostdin', '-y', ...inputOptions, '-i', input];
  await run('ffmpeg', [...command, '-map', '0:a:0', '-vn', '-t', '600', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', path.join(directory, audio)], signal, { timeoutMs: 180000 });
  // Retained video stays silent; Coverlane's audio player supplies synchronized
  // sound. Fit within 1080p and cap frame rate/threads for predictable processing.
  const hdr = ['smpte2084','arib-std-b67'].includes(video.color_transfer);
  const copy = video.codec_name === 'h264' && video.pix_fmt === 'yuv420p' && !hdr && Math.max(video.width,video.height)<=1920 && Math.min(video.width,video.height)<=1080;
  const maxRate = String(Math.min(4000000,Math.floor(46*1024*1024*8/duration)));
  const scale = "scale='min(1080,iw)':'min(1920,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2,setsar=1,fps=30";
  const filter = hdr ? `zscale=t=linear:npl=100,format=gbrpf32le,zscale=p=bt709,tonemap=tonemap=hable:desat=0,zscale=t=bt709:m=bt709:r=tv,${scale}` : scale;
  await run('ffmpeg', [...command, '-map', '0:v:0', '-an', '-sn', '-dn', '-t', '600', ...(copy ? ['-c:v','copy'] : ['-vf',filter,'-c:v','libx264','-preset','veryfast','-crf','23','-maxrate',maxRate,'-bufsize',maxRate,'-threads','2','-pix_fmt','yuv420p']), '-movflags', '+faststart', path.join(directory, retained)], signal, { timeoutMs: 600000 });
  await run('ffmpeg', ['-v', 'error', '-nostdin', '-y', ...inputOptions, '-i', image, '-map', '0:v:0', '-frames:v', '1', '-vf', 'scale=1080:1080:force_original_aspect_ratio=increase,crop=1080:1080,setsar=1', '-threads', '2', '-q:v', '3', path.join(directory, artwork)], signal);
  const measured = JSON.parse(await run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'json', path.join(directory, audio)], signal));
  const measuredDuration = Number(measured.format?.duration);
  if (!Number.isFinite(measuredDuration) || measuredDuration <= 0 || measuredDuration > 600.1) throw invalid('The audio could not be processed. Choose another video.');
  return { audio, video: retained, artwork, duration: Math.min(600, measuredDuration), bytes: (await stat(path.join(directory, audio))).size, color: await artworkColor(path.join(directory, artwork)) };
}
