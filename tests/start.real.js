/* The first moments: the page answers already, but the players are only being started. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test, { after, before } from 'node:test';
import { made, picture } from './help/made-up-tree.js';
import { DATA, start } from './help/run-server.js';
import { eventually } from './help/wait.js';

const lamp = made(1);
before(() => lamp.power());
after(() => lamp.power(false));

test('what is chosen while the players are being started is what they play', { timeout: 120000 }, async () => {
  const entry = { name: '', driver: 'govee', address: lamp.address, id: lamp.id, leds: 200 };
  const put = (name, text) => {
    const file = path.join(DATA, name);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, text);
  };
  put('strings.json', JSON.stringify([entry]));
  put('show.json', JSON.stringify({ id: null, params: {}, since: new Date().toISOString() }));
  // Finding the drivers takes a moment on a slow computer. Here it does so on any.
  const wait = 'await new Promise(done => setTimeout(done, 3000));';
  put('drivers/slow.js', `${wait} export default { id: 'slow', settings: [] };`);
  const drivers = process.env.TREE_DRIVERS;
  delete process.env.TREE_DRIVERS;                   // those of the tests: here it is the folder in the data
  const home = await start();
  process.env.TREE_DRIVERS = drivers;

  assert.equal((await home.state()).strings.length, 0, 'nobody plays yet');
  assert.equal((await home.post('show', { id: 'levels' })).show.id, 'levels');
  await home.post('lights', { brightness: 50 });
  await home.playing();
  // The pattern begins with a grey LED, however dim the tree is.
  await eventually('the lights show it', () => picture(lamp)?.slice(0, 3).every(value => value > 30), 15000);
});
