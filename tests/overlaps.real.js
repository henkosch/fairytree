/* Strings that share a part of a controller, because the files say so: the setup
 * would have refused them. The whole program, with a pretended E1.31 controller. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test, { after } from 'node:test';
import { FakeE131 } from './help/fake-dmx.js';
import { freePorts } from './help/pretended-lights.js';
import { DATA, kept, start } from './help/run-server.js';
import { eventually, pause } from './help/wait.js';

const [port] = await freePorts(1);
process.env.SACN_PORT = String(port);
const AT = '127.0.0.3';
const box = await new FakeE131({ address: AT, port, leds: 850, universe: 1 }).power();
after(() => box.power(false));

const entry = (name, universe, leds) => ({ name, driver: 'e131', address: AT, leds, universe });
/** Universes 1 and 2; 2 again; 3 and 4; and on the other tree 4 again; 5. */
const FILES = {
  trees: [{ id: '1', name: 'Hall' }, { id: '2', name: 'Porch' }],
  strings: [entry('Low', 1, 200), entry('Middle', 2, 100), entry('High', 3, 200)],
  'trees/2/strings': [entry('Door', 4, 100), entry('Window', 5, 100)],
};

test('of two strings on the same universe the later one is not played, and the page says so', { timeout: 120000 }, async () => {
  fs.mkdirSync(path.join(DATA, 'trees', '2'), { recursive: true });
  for (const [name, value] of Object.entries(FILES)) fs.writeFileSync(path.join(DATA, `${name}.json`), JSON.stringify(value));
  const home = await start();
  const strings = async tree => (await home.state(tree)).strings;
  const inShort = list => list.map(({ name, driver, playing, detail }) => [name, driver, playing, detail]);
  const played = async (tree, names) => eventually(`${names} play`, async () => {
    const list = await strings(tree);
    return list.filter(one => one.playing).map(one => one.name).join() === names && list;
  }, 30000, home.said);
  assert.deepEqual(inShort(await played(1, 'Low,High')),
    [['Low', 'e131', true, ''], ['Middle', 'e131', false, 'overlaps'], ['High', 'e131', true, '']]);
  assert.deepEqual(inShort(await played(2, 'Window')), [['Door', 'e131', false, 'overlaps'], ['Window', 'e131', true, '']]);
  await pause(1500);
  assert.equal(box.senders.size, 3, 'one for each string that plays');
  assert.deepEqual(box.faults, []);
  assert.match(home.said(), /\[string 2\] not played: another string has a part of its controller/);
  assert.match(home.said(), /\[tree 2, string 1\] not played/);
  for (const [name, value] of Object.entries(FILES)) assert.deepEqual(kept(name), value, `${name} is as it was`);

  // The one that was in the way is taken off its tree: the other one plays now, without a restart.
  const { revision } = await home.get('setup', 1);
  const saved = await home.post('setup', { revision, strings: [entry('Low', 1, 200)] }, 1);
  assert.equal(saved.status, 200);
  assert.deepEqual(inShort(await played(2, 'Door,Window')), [['Door', 'e131', true, ''], ['Window', 'e131', true, '']]);
  assert.deepEqual(kept('trees/2/strings'), FILES['trees/2/strings']);
});
