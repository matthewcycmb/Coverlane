import { existsSync, writeFileSync, appendFileSync, readFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';

const file = '.env.local';
if (!existsSync(file) || !/^EXPO_PUBLIC_API_TOKEN=.+/m.test(readFileSync(file, 'utf8'))) {
  const line = `\n# Local prototype pairing key. Bundled into the app; never use this for a public deployment.\nEXPO_PUBLIC_API_TOKEN=${randomBytes(32).toString('hex')}\n`;
  if (existsSync(file)) appendFileSync(file, line);
  else writeFileSync(file, line, { mode: 0o600 });
}
console.log('Coverlane local pairing is ready.');
if (!/^SONGIFY_ADMIN_TOKEN=.+/m.test(readFileSync(file, 'utf8'))) {
  appendFileSync(file, `\n# Server-only developer credential. Never prefix with EXPO_PUBLIC or bundle it.\nSONGIFY_ADMIN_TOKEN=${randomBytes(32).toString('hex')}\n`);
}
