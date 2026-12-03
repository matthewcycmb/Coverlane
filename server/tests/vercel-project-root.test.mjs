import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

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
