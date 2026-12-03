import './setup.mjs';
import { spawn } from 'node:child_process';
import { setTimeout as delay } from 'node:timers/promises';

const port = process.env.SONGIFY_PORT || '8787';
const running = await fetch(`http://127.0.0.1:${port}/health`).then(r => r.json()).then(j => j.service === 'songify').catch(() => false);
const api = running ? null : spawn(process.execPath, ['server/index.mjs'], { stdio: 'inherit' });
let ready = running;
for (let i = 0; i < 30 && !ready; i++) {
  await delay(300);
  ready = await fetch(`http://127.0.0.1:${port}/health`).then(r => r.ok).catch(() => false);
  if (api?.exitCode !== null && api?.exitCode !== undefined) process.exit(api.exitCode || 1);
}
if (!ready) { api?.kill(); throw new Error('Coverlane import service did not start.'); }
const expo = spawn(process.execPath, ['node_modules/expo/bin/cli', 'start', ...process.argv.slice(2)], { stdio: 'inherit', env: { ...process.env, EXPO_PUBLIC_API_PORT: port } });
const cleanup = () => { expo.kill('SIGTERM'); api?.kill('SIGTERM'); };
process.on('SIGINT', cleanup);
process.on('SIGTERM', cleanup);
expo.on('exit', code => { api?.kill('SIGTERM'); process.exitCode = code || 0; });
