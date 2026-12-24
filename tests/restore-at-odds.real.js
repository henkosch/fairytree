/* Restoring all settings while the files and the tree say two different things: something
 * could not be saved, or a string is set aside. The whole program, with a pretended
 * E1.31 controller. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test, { after } from 'node:test';
import e131 from '../player/drivers/e131.js';
import { FakeE131 } from './help/fake-dmx.js';
import { freePorts } from './help/pretended-lights.js';
import { DATA, kept, start, stop } from './help/run-server.js';
import { eventually } from './help/wait.js';

const [port] = await freePorts(1);
process.env.SACN_PORT = String(port);
const AT = '127.0.0.3';
const box = await new FakeE131({ address: AT, port, leds: 1530, universe: 1 }).power();
after(() => box.power(false));

/** As the setup writes them: with every setting that has a usual value, in their order. */
function string(name, universe, leds = 100) {
  const given = { address: AT, leds, universe };
  const all = e131.settings.map(({ key, preset }) => [key, given[key] ?? preset]);
  return { name, driver: 'e131', ...Object.fromEntries(all.filter(([, value]) => value !== undefined)) };
}
const TREES = [{ id: '1', name: 'Hall' }, { id: '2', name: 'Porch' }];
/** Begins with nothing but these strings. */
async function startWith(first, second) {
  fs.rmSync(DATA, { recursive: true, force: true });
  fs.mkdirSync(path.join(DATA, 'trees', '2'), { recursive: true });
  for (const [name, value] of Object.entries({ trees: TREES, strings: first, 'trees/2/strings': second })) {
    fs.writeFileSync(path.join(DATA, `${name}.json`), JSON.stringify(value));
  }
  return start();
}
/** Nothing can be written over a folder: so this file alone cannot be saved. Those of a restore have another name
 * beside it until they take their places. */
const block = name => fs.mkdirSync(path.join(DATA, `${name}.json.tmp`));
const played = (home, tree, names) => eventually(`${names} play`, async () => {
  const { strings } = await home.state(tree);
  return strings.filter(one => one.playing).map(one => one.name).join() === names && strings;
}, 30000, home.said);

test('what could not be saved is in the file, and goes on when other settings are restored', { timeout: 120000 }, async () => {
  const home = await startWith([string('Low', 1)], [string('Door', 4)]);
  const post = async (what, body, tree) => {
    const { status, ...answer } = await home.post(what, body, tree);
    assert.equal(status, 200, `${what}: ${JSON.stringify(answer)}`);
    return answer;
  };
  await played(home, 1, 'Low');
  await played(home, 2, 'Door');
  await post('show', { id: 'galaxy' });
  await post('lights', { brightness: 80 }, 2);
  for (const name of ['show', 'trees/2/tree']) block(name);
  await post('show', { id: 'snow' });
  await post('lights', { brightness: 35 }, 2);         // answered before anybody can know
  await eventually('both are said', async () => (
    (await home.state(1)).unsaved.join() === 'show' && (await home.state(2)).unsaved.join() === 'brightness'
  ));
  assert.deepEqual([kept('show').id, kept('trees/2/tree').brightness], ['galaxy', 80]);

  const file = await home.get('settings-backup');
  assert.equal(file.trees[1].brightness, 35);
  await post('settings-backup/restore', { ...file, home: { fps: 20 } });
  assert.deepEqual(box.faults, [], 'the players went on');
  const [hall, porch] = [await home.state(1), await home.state(2)];
  assert.deepEqual([hall.show.id, hall.unsaved, hall.fps], ['snow', [], 20], 'the tree goes on with what was on');
  assert.deepEqual([porch.brightness, porch.unsaved], [35, []]);
  assert.deepEqual([kept('show').id, kept('trees/2/tree').brightness], ['snow', 35]);

  // Switched off, and only the file does not know: they stay dark, and come back as they were.
  await post('lights', { on: false });
  assert.deepEqual([(await home.state()).unsaved, kept('show').id], [['show'], 'snow']);
  await post('settings-backup/undo', { saved: (await home.get('settings-backup/before')).saved });
  assert.deepEqual([(await home.state()).show.id, kept('show').id], [null, null]);
  assert.equal((await post('lights', { on: true })).show.id, 'snow');
  await stop(home.server);
  box.faults.length = 0;
});

test('a string that is set aside plays as soon as settings are restored that have room for it', { timeout: 120000 }, async () => {
  const home = await startWith([string('Low', 1, 500), string('Middle', 2)], [string('Door', 3), string('Window', 4)]);
  assert.deepEqual((await played(home, 1, 'Low')).map(one => one.detail), ['', 'overlaps']);
  assert.deepEqual((await played(home, 2, 'Window')).map(one => one.detail), ['overlaps', '']);
  // Such settings could not be restored, so they are not saved either, and whoever goes on is told so before.
  const refused = await home.post('settings-backup/check', fileOf([string('Low', 1)], []));
  assert.equal(refused.no_way_back.part, 'strings');
  const answer = await fetch(`${home.url}api/settings-backup`);
  assert.equal(answer.status, 409);
  assert.match((await answer.json()).reason, /^string 2 \(Middle\): another string/);

  box.faults.length = 0;
  const strings = [[string('Low', 1, 500), string('Middle', 5)], [string('Door', 6), string('Window', 4)]];
  const senders = box.senders.size;
  assert.equal((await home.post('settings-backup/restore', fileOf(...strings))).status, 200);
  assert.deepEqual((await played(home, 1, 'Low,Middle')).map(one => one.driver), ['e131', 'e131']);
  assert.deepEqual((await played(home, 2, 'Door,Window')).map(one => one.detail), ['', '']);
  await eventually('all four send', () => box.senders.size === senders + 2);
  assert.deepEqual(box.faults, [], 'those that played went on without a gap in their numbers');
  assert.deepEqual([kept('strings'), kept('trees/2/strings')], strings);
  assert.equal(await home.get('settings-backup/before'), null);
  await stop(home.server);
});
function fileOf(first, second) {
  const trees = TREES.map((tree, i) => ({ ...tree, strings: [first, second][i] }));
  return { program: 'magic-fairy-tree', format: 1, version: '1.0.0', saved: '2026-12-23T17:00:00.000Z', trees };
}
