// Export the supplied mark into the existing icon palette. No redrawing: every
// variant uses the same pixel coverage from the original white-on-black artwork.
import { readFileSync, writeFileSync, copyFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { PNG } from 'pngjs';

const sourcePath = 'assets/branding/coverlane-source.png';
const source = PNG.sync.read(readFileSync(sourcePath));
if (source.width !== 1024 || source.height !== 1024) throw new Error('The master must be 1024 × 1024.');
const palette = JSON.parse(readFileSync('assets/app-icons/catalog.json', 'utf8'));
const rgb = hex => hex.slice(1).match(/../g).map(value => parseInt(value, 16));
const coverage = offset => Math.max(0, Math.min(1, ((source.data[offset] + source.data[offset + 1] + source.data[offset + 2]) / 3 - 3) / 249));
for (const icon of palette) {
  const background = rgb(icon.color), foreground = rgb(icon.ink);
  const output = new PNG({ width: 1024, height: 1024 });
  for (let offset = 0; offset < output.data.length; offset += 4) {
    const amount = coverage(offset);
    for (let channel = 0; channel < 3; channel++) output.data[offset + channel] = Math.round(background[channel] * (1 - amount) + foreground[channel] * amount);
    output.data[offset + 3] = 255;
  }
  // The store/default icon is the supplied image, with only format conversion.
  writeFileSync(icon.file, icon.id === 'dark' ? PNG.sync.write(source, { colorType: 2 }) : PNG.sync.write(output, { colorType: 2 }));
}
copyFileSync('assets/icon.png', 'assets/app-icons/graphite.png');
copyFileSync('assets/icon.png', 'assets/splash-icon.png');
copyFileSync('assets/icon.png', 'assets/favicon.png');
copyFileSync('assets/icon.png', 'website/assets/coverlane-v2.png');
// Retain old asset URLs for cached pages and existing shared links.
copyFileSync('assets/icon.png', 'website/assets/coverlane.png');

// The compact website mark uses a tighter canvas so it remains legible at 36px.
const compact = new PNG({ width: 640, height: 640 });
PNG.bitblt(source, compact, 192, 192, 640, 640, 0, 0);
const compactPath = 'website/assets/coverlane-mark-v2.png';
writeFileSync(compactPath, PNG.sync.write(compact, { colorType: 2 }));
const resized = spawnSync('sips', ['-z', '120', '120', compactPath], { encoding: 'utf8' });
if (resized.status) throw new Error(resized.stderr);
copyFileSync(compactPath, 'website/assets/coverlane-mark.png');
console.log('Exported the original logo, six opaque icon colors, launch image, and compact website mark.');
