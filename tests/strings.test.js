/* The strings of a tree, as the server keeps them: what the player finds out about one is kept
 * (server/trees/strings.js). */
import assert from 'node:assert/strict';
import test from 'node:test';
import { openStrings } from '../server/trees/strings.js';

const ONE = { name: 'Low', driver: 'govee', address: '192.0.2.1', id: 'one', leds: 100 };
const TWO = { name: '', driver: 'govee', address: '192.0.2.2', leds: 100 };
/** The strings of a data folder with only these in it. `disk.full`: nothing can be written. */
function openWith(strings) {
  const disk = { full: false, strings, writes: 0 };
  const store = {
    read: name => (name === 'strings' ? disk.strings : null),
    write(name, value) {
      if (disk.full) throw new Error('strings.json not saved: no space');
      Object.assign(disk, { [name]: value, writes: disk.writes + 1 });
    },
  };
  return { disk, strings: openStrings(store) };
}

test('a new address, or an id that nobody knew, is kept', () => {
  const { disk, strings } = openWith([ONE, TWO]);
  strings.found({ was: ONE, id: 'one', address: '192.0.2.9' });
  strings.found({ was: TWO, id: 'two', address: TWO.address });
  const wanted = [{ ...ONE, address: '192.0.2.9' }, { ...TWO, id: 'two' }];
  assert.deepEqual([strings.all(), disk.strings], [wanted, wanted]);
  strings.found({ was: TWO, id: 'two', address: TWO.address });
  assert.equal(disk.writes, 2, 'nothing new is nothing to be written');
});

test('it is kept as soon as there is room on the disk, and holds until then', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  t.mock.method(console, 'log', () => {});
  const { disk, strings } = openWith([ONE]);
  disk.full = true;
  strings.found({ was: ONE, id: 'one', address: '192.0.2.9' });
  assert.deepEqual([strings.all()[0].address, disk.strings[0].address], ['192.0.2.9', '192.0.2.1']);
  disk.full = false;
  t.mock.timers.tick(60e3);
  assert.equal(disk.strings[0].address, '192.0.2.9');
  strings.close();
});

test('what is said of lights that somebody has just taken off changes nothing', () => {
  const { disk, strings } = openWith([ONE]);
  // Another name does not matter: they are the same lights.
  strings.use([{ ...ONE, name: 'High' }, TWO]);
  strings.found({ was: ONE, id: 'one', address: '192.0.2.9' });
  assert.deepEqual(strings.all().map(({ name, address }) => [name, address]), [['High', '192.0.2.9'], ['', '192.0.2.2']]);
  strings.use([TWO]);
  strings.found({ was: { ...ONE, address: '192.0.2.9' }, id: 'one', address: '192.0.2.10' });
  assert.deepEqual([strings.all(), disk.writes], [[TWO], 1]);
  strings.use([]);
  strings.found({ was: TWO, id: 'two', address: TWO.address });
  assert.equal(disk.writes, 1, 'and simulated ones are never kept');
});
