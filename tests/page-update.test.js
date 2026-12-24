/* An open page goes over to a newer one by itself, but never under somebody's hands. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { pageVersion } from '../server/api/page-version.js';
import { announcer } from '../frontend/data/announcer.js';
import { loadAnew } from '../frontend/data/sign-in-again.js';
import { openPageUpdate } from '../frontend/shell/page-update.js';

test('the version changes with the files of the page, not with a new video', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'tree-page-'));
  t.after(() => fs.rmSync(root, { recursive: true }));
  for (const folder of ['frontend/clips', 'effects/calm', 'shared/node', 'server']) {
    fs.mkdirSync(path.join(root, folder), { recursive: true });
  }
  const versionWith = (file, text) => {
    fs.writeFileSync(path.join(root, file), text);
    return pageVersion(root);
  };
  let before = versionWith('frontend/main.js', 'one');
  for (const other of ['frontend/clips/snow.mp4', 'shared/node/log.js', 'server/main.js']) {
    assert.equal(versionWith(other, 'something'), before, other);
  }
  for (const file of ['frontend/main.js', 'frontend/index.html', 'effects/calm/dusk.js', 'shared/blend.js']) {
    const now = versionWith(file, 'three');
    assert.notEqual(now, before, file);
    before = now;
  }
});

test('it loads itself anew when nobody touches it, or when somebody comes back to it', t => {
  t.mock.timers.enable({ apis: ['Date'] });
  const heard = {};
  globalThis.addEventListener = (what, listener) => (heard[what] = listener);
  globalThis.document = { hidden: false, addEventListener: globalThis.addEventListener };
  const realTree = announcer();
  let isFree = true;
  let times = 0;
  const reload = () => times++;
  openPageUpdate({ realTree, mayLeave: () => isFree, reload });
  const news = page => realTree.tell({ page });

  realTree.tell(null);
  news('a');
  t.mock.timers.tick(60000);
  news('a');
  assert.equal(times, 0, 'the same page');

  heard.pointerdown();
  news('b');
  assert.equal(times, 0, 'somebody is using it');
  t.mock.timers.tick(21000);
  isFree = false;
  news('b');
  assert.equal(times, 0, 'somebody is making something');
  isFree = true;
  news('b');
  assert.equal(times, 1);

  heard.pointerdown();
  heard.visibilitychange();
  news('b');
  assert.equal(times, 2, 'they have just come back');
});

test('before it loads itself anew it asks whether there is a page to be had', async () => {
  let times = 0;
  globalThis.location = { reload: () => times++ };
  for (const answer of [{ ok: false, status: 401 }, { ok: false, status: 502 }, null]) {
    globalThis.fetch = async () => answer ?? Promise.reject(new TypeError('no network'));
    await loadAnew();
  }
  assert.equal(times, 0, 'it would only show an error');
  globalThis.fetch = async () => ({ ok: true });
  await loadAnew();
  assert.equal(times, 1);
});
