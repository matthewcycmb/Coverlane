import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile, mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import path from 'node:path';

const root = fileURLToPath(new URL('../../', import.meta.url));

test('accidental Vercel repository-root deployment fails before it can replace production with an empty site', async () => {
  const config = JSON.parse(await readFile(new URL('../../vercel.json', import.meta.url), 'utf8'));
  for (const stage of ['installCommand', 'buildCommand']) {
    assert.equal(typeof config[stage], 'string');
    const result = spawnSync(config[stage], { cwd: root, shell: true, encoding: 'utf8', timeout: 5000 });
    assert.equal(result.status, 1, `${stage} must reject the incorrect root`);
    assert.match(result.stderr, /Root Directory.*website/);
  }
});

test('Git deployment includes the website package and routes while excluding mobile dependencies and private state', async () => {
  const folder = await mkdtemp(path.join(tmpdir(), 'coverlane-deploy-files-'));
  try {
    // Vercel gives a project-level ignore file precedence over the repository file.
    const rules = await readFile(path.join(root, 'website/.vercelignore'), 'utf8')
      .catch(error => { if (error.code !== 'ENOENT') throw error; return readFile(path.join(root, '.vercelignore'), 'utf8'); });
    await writeFile(path.join(folder, '.gitignore'), rules);
    assert.equal(spawnSync('git', ['init', '-q'], { cwd: folder }).status, 0);
    const kept = ['website/package.json', 'website/package-lock.json', 'website/vercel.json', 'website/scripts/build.mjs', 'website/api/home.js', 'website/api/artist.js', 'website/src/main.tsx', 'website/assets/coverlane-mark.png', 'vercel.json', 'scripts/reject-root-vercel-deploy.mjs'];
    const excluded = ['package.json', 'package-lock.json', '.data/private/operator-key', 'website/.env.local', 'website/.vercel/project.json', 'website/node_modules/test/index.js', 'website/dist/player.js'];
    for (const file of [...kept, ...excluded]) {
      await mkdir(path.dirname(path.join(folder, file)), { recursive: true });
      await writeFile(path.join(folder, file), 'fixture');
    }
    const result = spawnSync('git', ['-c', 'core.excludesFile=/dev/null', 'check-ignore', '--no-index', '--stdin'], { cwd: folder, input: [...kept, ...excluded].join('\n') + '\n', encoding: 'utf8' });
    assert.equal(result.status, 0);
    const ignored = new Set(result.stdout.trim().split('\n'));
    for (const file of kept) assert.equal(ignored.has(file), false, `Required build input excluded: ${file}`);
    for (const file of excluded) assert.equal(ignored.has(file), true, `Private/unrelated input included: ${file}`);
  } finally { await rm(folder, { recursive: true, force: true }); }
});
