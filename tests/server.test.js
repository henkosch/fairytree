/* The whole program as a new user meets it: no settings, no lights. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { eventually } from './fake-govee.js';
import { DATA, start, stop } from './run-server.js';

test('starts with nothing, plays, does what it is asked, and goes on after a crash', { timeout: 30000 }, async () => {
  const first = await start(), { post } = first;
  const state = await first.playing();
  assert.equal(state.show.id, 'candles');
  assert.deepEqual(state.strings.map(s => [s.driver, s.leds, s.points, s.ok]), [['simulated', 200, 200, true], ['simulated', 200, 200, true]]);
  assert.ok(!fs.existsSync(DATA), 'nothing is written until there is something to keep');
  assert.equal((await fetch(first.url)).status, 200);

  const nested = '['.repeat(40000) + ']'.repeat(40000);
  const odd = await post('show', `{"id":"sea","params":{"wave_s":${nested},"nothing_of_it":1,"seed":"x","__proto__":{"a":1},"constructor":2}}`);
  assert.deepEqual([odd.status, odd.show.id, odd.show.params], [200, 'sea', {}], 'only what the effect has');

  assert.equal((await post('show', { id: 'aurora', params: { fold_s: 5 } })).show.id, 'aurora');
  const { since } = (await first.state()).show;
  assert.deepEqual((await post('show', { id: 'aurora', params: { fold_s: 6 } })).show, { id: 'aurora', params: { fold_s: 6 }, since });
  assert.deepEqual((await post('favourite', { id: 'snow', on: true })).favourites, ['snow']);
  assert.deepEqual((await post('favourite', { id: 'aurora', on: true })).favourites, ['snow', 'aurora']);
  assert.deepEqual((await post('favourite', { id: 'snow', on: false })).favourites, ['aurora']);
  const rotating = await post('rotate', { on: true });
  assert.ok(rotating.rotate && rotating.next_s > 100, 'a favourite is on: it gets its turn');

  for (const bad of [{ id: 'nonsense' }, {}, '{', '5', { id: 'aurora', params: [1] }, { id: ['aurora'] }]) assert.equal((await post('show', bad)).status, 400, JSON.stringify(bad));
  assert.equal((await post('favourite', { id: '__proto__', on: true })).status, 400);
  assert.equal((await post('nonsense', {})).status, 404);
  assert.equal((await first.state()).show.id, 'aurora');

  const log = await (await fetch(first.url + 'api/log')).text();
  assert.match(log, /^version /);
  assert.match(log, /show aurora/);
  assert.doesNotMatch(log, /\d+\.\d+\.\d+\.\d+:/);

  await eventually('tuning is saved, a second later', () => fs.readFileSync(path.join(DATA, 'show.json'), 'utf8').includes('"fold_s": 6'));
  await stop(first.server);
  const second = await start(), again = await second.playing();
  assert.deepEqual(again.show, { id: 'aurora', params: { fold_s: 6 }, since });
  assert.deepEqual([again.favourites, again.rotate], [['aurora'], true]);
  assert.equal((await second.post('show', { id: null })).show.id, null);
  await stop(second.server);
});

test('with --no-players it only serves the pages', { timeout: 10000 }, async () => {
  const pages = await start('--no-players'), state = await pages.state();
  assert.equal(state.players, false);
  assert.deepEqual(state.strings, []);
});

test('starts whatever is wrong with its files', { timeout: 20000 }, async () => {
  fs.mkdirSync(DATA, { recursive: true });
  for (const name of ['strings', 'layout', 'favourites', 'show', 'profiles']) {
    fs.rmSync(path.join(DATA, name + '.json.bak'), { force: true });
    fs.writeFileSync(path.join(DATA, name + '.json'), name === 'layout' ? '{"strings": [{"points": [[1, 2]]}]}' : '[null]');
  }
  // Not even the damaged one can be put aside: a folder is in its place.
  fs.mkdirSync(path.join(DATA, 'strings.json.damaged'));
  const { playing, url } = await start(), state = await playing();
  assert.deepEqual([state.show.id, state.strings.length], ['candles', 2]);
  assert.equal(await (await fetch(url + 'api/layout')).json(), null);
});
