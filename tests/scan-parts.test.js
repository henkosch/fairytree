/* Parts of the scan on the server, without a server and without a video. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { openJobs } from '../server/scan-jobs.js';
import { openPattern } from '../server/scan-pattern.js';
import { openStore } from '../server/store.js';
import { settled } from './help/wait.js';

test('what was on before the very first pattern is kept, so it comes back after a restart', t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'tree-pattern-'));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  let on = { id: 'aurora', params: { low_s: 3 }, since: new Date().toISOString() };
  const show = {
    get: () => on,
    set(id, params) {
      on = { id, params, since: new Date().toISOString() };
    },
  };
  const open = () => openPattern({ store: openStore(folder), show, find: id => ({ id }) });
  open().begin({});
  assert.equal(on.id, 'scan');
  open().end();
  assert.equal(on.id, 'aurora');
  assert.deepEqual(on.params, { low_s: 3 });
});

test('a missing ffmpeg is looked for only while somebody wants to know', async t => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  let looks = 0;
  let isInstalled = false;
  const jobs = openJobs({
    isThere: async () => {
      looks++;
      return isInstalled;
    },
  });
  t.after(jobs.close);
  const wait = async seconds => {
    for (let s = 0; s < seconds; s += 10) {
      t.mock.timers.tick(10e3);
      await Promise.resolve();
      await Promise.resolve();
    }
  };
  let calls = 0;
  jobs.join(() => calls++);
  await wait(60);
  assert.equal(looks, 0, 'nobody scans');
  assert.equal(jobs.hasFfmpeg(), null);
  await settled();
  assert.equal(jobs.hasFfmpeg(), false);
  await wait(60);
  assert.equal(looks, 2, 'the page was closed again');
  isInstalled = true;
  jobs.hasFfmpeg();
  await wait(10);
  assert.equal(jobs.hasFfmpeg(), true);
  await wait(60);
  assert.equal(looks, 3);
  await settled();
  assert.ok(calls > 0);
});
