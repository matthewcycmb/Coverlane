import test from 'node:test';
import assert from 'node:assert/strict';
import { run } from '../media.mjs';

test('media commands return output within an explicit processing budget', async () => {
  const result = await run(process.execPath, ['-e', 'setTimeout(() => process.stdout.write("finished"), 80)'], undefined, { timeoutMs: 5000 });
  assert.equal(result, 'finished');
});

test('media commands enforce their processing budget and identify a timeout', async () => {
  await assert.rejects(
    run(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], AbortSignal.timeout(3000), { timeoutMs: 50 }),
    /timed out after 50 milliseconds/,
  );
});

test('cancellation still stops a command with a longer processing budget', async () => {
  await assert.rejects(
    run(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], AbortSignal.timeout(50), { timeoutMs: 300000 }),
    { name: 'AbortError' },
  );
});

test('media command budgets cannot be unbounded or invalid', async () => {
  for (const timeoutMs of [0, -1, NaN, Infinity, 600001]) {
    await assert.rejects(run(process.execPath, ['-e', ''], undefined, { timeoutMs }), RangeError);
  }
});
