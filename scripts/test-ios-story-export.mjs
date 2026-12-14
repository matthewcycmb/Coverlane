import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';

if (process.platform !== 'darwin') throw new Error('This check needs macOS AVFoundation and Swift.');
const work = mkdtempSync(join(tmpdir(), 'coverlane-story-export-'));
try {
  execFileSync('swiftc', ['-O', 'modules/coverlane-story-video/ios/StoryVideoExporter.swift', 'tests/native/StoryExportCore.swift', '-o', join(work, 'check')], { stdio: 'inherit' });
  execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=size=1080x1920:rate=30', '-t', '16', '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', join(work, 'video.mp4')]);
  execFileSync('ffmpeg', ['-v', 'error', '-f', 'lavfi', '-i', 'anullsrc=r=44100:cl=stereo', '-t', '16', '-c:a', 'aac', join(work, 'audio.m4a')]);
  execFileSync(join(work, 'check'), [join(work, 'video.mp4'), join(work, 'audio.m4a'), ...(process.argv[2] ? [process.argv[2]] : [])], { stdio: 'inherit', timeout: 60000 });
} finally { rmSync(work, { recursive: true, force: true }); }
