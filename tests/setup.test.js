/* From an empty install to a playing tree, only with what the page can ask. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test, { after, before } from 'node:test';
import { eventually, flowing, forget, made, picture } from './made-up-tree.js';
import { DATA, start } from './run-server.js';

const lamps = [made(1), made(2)], [one, two] = lamps;
const entry = (lamp, name) => ({ name, driver: 'govee', address: lamp.address, id: lamp.id, leds: 200 });
const saved = name => JSON.parse(fs.readFileSync(path.join(DATA, name + '.json'), 'utf8'));
let tree;
before(async () => { await Promise.all(lamps.map(l => l.power())); tree = await start(); await tree.playing(); });
after(() => Promise.all(lamps.map(l => l.power(false))));

test('the search finds the lights, and one can be made to blink', { timeout: 20000 }, async () => {
  assert.equal((await tree.state()).set_up, false);
  const empty = await (await fetch(tree.url + 'api/setup')).json();
  assert.deepEqual([empty.strings, empty.wound, empty.measured], [[], null, false]);
  assert.ok(empty.drivers.find(d => d.id === 'govee').settings.some(s => s.key === 'address' && s.required));

  const { found, port_taken } = await tree.post('setup/search', {});
  assert.equal(port_taken, false);
  assert.deepEqual(found.map(f => [f.driver, f.address, f.id, f.leds]).sort(), lamps.map(l => ['govee', l.address, l.id, 200]));
  assert.deepEqual((await tree.post('setup/search', { address: two.address })).found.map(f => f.id), [two.id]);
  assert.deepEqual((await tree.post('setup/search', { address: '127.0.0.5' })).found, []);
  assert.equal((await tree.post('setup/search', { address: 'a b' })).status, 400);

  forget(lamps);
  assert.equal((await tree.post('setup/blink', entry(two))).status, 200);
  await eventually('it blinks', () => new Set(two.frames.map(f => f.rgb.some(v => v))).size === 2, 5000);
  await eventually('and is left alone again', () => two.streaming === 0, 6000);
  assert.equal(one.frames.length, 0);
});

test('saving puts the strings on the tree at once, with a tree wound like theirs', { timeout: 20000 }, async () => {
  const answer = await tree.post('setup', { strings: [entry(one, ' Low '), entry(two)], wound: { from: 'top', turns: 5, clockwise: true, junk: 1 } });
  assert.equal(answer.status, 200);
  assert.deepEqual(answer.wound, { turns: 5, from: 'top', clockwise: true, stacked: false });
  assert.deepEqual([answer.strings[0].name, answer.measured], ['Low', false]);
  await eventually('both play', () => lamps.every(flowing), 5000);
  const state = await tree.playing();
  assert.deepEqual(state.strings.map(s => [s.driver, s.name, s.leds, s.points]), [['govee', 'Low', 200, 200], ['govee', '', 200, 200]]);
  assert.equal(state.set_up, true);
  assert.deepEqual(saved('strings'), [entry(one, 'Low'), entry(two, '')]);
  const layout = await (await fetch(tree.url + 'api/layout')).json();
  assert.ok(layout.strings[0].points[0][2] > layout.strings[0].points[199][2], 'from the top');
  assert.doesNotMatch(await (await fetch(tree.url + 'api/log')).text(), /127\.0\.0\.2/);
});

test('another order, and one that is played blinks where it is', { timeout: 20000 }, async () => {
  await tree.post('show', { id: 'levels' });
  assert.equal((await tree.post('setup', { strings: [entry(two), entry(one)] })).status, 200);
  await eventually('both play', async () => lamps.every(flowing) && (await tree.playing()).strings.every(s => s.leds === 200), 5000);
  assert.equal(two.starts + one.starts <= 4, true, 'nobody was sent home in between');
  await tree.post('setup/blink', entry(one));
  await eventually('the whole string', () => picture(one).every(v => v > 100), 2000);
  assert.ok(!picture(two).every(v => v > 100));
});

test('a string less gets its own mode back, and the other plays on', { timeout: 20000 }, async () => {
  assert.equal((await tree.post('setup', { strings: [entry(one)] })).status, 200);
  await eventually('string two is free', () => two.streaming === 0, 3000);
  forget(lamps);
  await eventually('string one plays', () => flowing(one), 5000);
  assert.equal(two.frames.length, 0);
  assert.equal((await tree.state()).strings.length, 1);
});

test('what cannot work is refused, and changes nothing', async () => {
  const strings = await (await fetch(tree.url + 'api/setup')).json();
  for (const bad of [undefined, {}, [null], [{ driver: 'nonsense' }], [{ driver: 'govee', leds: 200 }], [{ ...entry(one), leds: '200' }], [{ ...entry(one), leds: 999 }], [{ ...entry(one), leds: 1e9 }],
    [entry(one), entry(one)], [{ ...entry(one), address: { a: 1 } }], Array(60).fill(entry(one)), Array.from({ length: 5 }, () => ({ driver: 'simulated', leds: 1500 }))]) {
    const answer = await tree.post('setup', { strings: bad });
    assert.equal(answer.status, 400, JSON.stringify(bad)?.slice(0, 80));
  }
  assert.equal((await tree.post('setup/blink', { driver: 'govee' })).status, 400);
  assert.deepEqual(await (await fetch(tree.url + 'api/setup')).json(), strings);
});

test('without any string it is the simulated tree again; and a measured tree stays measured', { timeout: 20000 }, async () => {
  assert.equal((await tree.post('setup', { strings: [] })).status, 200);
  assert.deepEqual((await tree.playing()).strings.map(s => s.driver), ['simulated', 'simulated']);
  assert.equal((await tree.state()).set_up, false);
  const { strings } = saved('layout');
  fs.writeFileSync(path.join(DATA, 'layout.json'), JSON.stringify({ strings }));
  assert.equal((await tree.post('setup', { strings: [entry(one)] })).measured, true);
  assert.deepEqual(saved('layout'), { strings });
});
