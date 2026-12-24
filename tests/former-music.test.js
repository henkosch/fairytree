/* An installation from the time when following music was a mode of the tree: the whole way, a server that starts on its
 * files. The function by itself: sound.test.js. */
import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import { DATA, start, stop } from './help/run-server.js';
import { openStore } from '../server/store.js';

const music = { on: true, effect: 'marbles', sensitivity: 0.3, device: null };
const evening = { id: 'velvet', params: {}, since: new Date(Date.now() - 3600e3).toISOString() };
/** A slot for the whole week, whose group takes turns every two minutes. */
const SLOT = { id: 'a', days: [1], start: '00:00', play: { group: 'party' }, every_min: 2, brightness: 50 };

test('after an update the effect of the music stays on, on every tree, whatever took turns before', async () => {
  const store = openStore(DATA), [second, third] = ['2', '3'].map(id => store.inside(`trees/${id}`));
  store.write('trees', [{ id: '1', name: 'One' }, { id: '2', name: 'Two' }, { id: '3', name: 'Three' }]);
  third.write('timetable', { on: true, slots: [SLOT] });
  // The third one is in the middle of its slot when the program is stopped.
  const before = await start('--no-players');
  const { timetable, by } = await before.state(3);
  assert.deepEqual([timetable.now, timetable.by_hand, by], ['a', false, 'timetable']);
  await stop(before.server);

  store.write('settings', { brightness: 40, music });
  store.write('favourites', { ...store.read('favourites'), rotate: true });
  second.write('tree', { ...second.read('tree'), music, rotate: true });
  third.write('tree', { ...third.read('tree'), music });
  for (const one of [store, second, third]) one.write('show', evening);
  let home = await start('--no-players');
  for (const again of [false, true]) {
    if (again) {
      await stop(home.server);
      home = await start('--no-players');
    }
    for (const tree of [1, 2, 3]) {
      const { show, rotate, by: who, microphone } = await home.state(tree);
      assert.deepEqual([show.id, rotate, who], ['marbles', false, 'hand'], `tree ${tree}`);
      assert.equal(microphone.sensitivity, 0.3);
    }
    assert.equal((await home.state(3)).timetable.by_hand, true, 'until the next slot');
  }
});
