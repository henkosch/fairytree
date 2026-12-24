/* What is found out or noted while the program runs holds also if it cannot be saved, and is saved later. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { openBrokerSettings } from '../server/home-assistant/settings.js';
import { openBook } from '../effects/engine/catalogue/book.js';
import { find, shows } from '../effects/engine/catalogue/catalogue.js';
import { openSaveWithRetry } from '../server/storage/save-with-retry.js';

test('the trees the broker knows of are noted in any case, and it is not tried every second', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  t.mock.method(console, 'log', () => {});
  let isFull = true, tries = 0, kept = {};
  const settings = openBrokerSettings({
    read: () => kept,
    write(name, value) {
      tries++;
      if (isFull) throw new Error('no space left');
      kept = value;
    },
  });
  for (let second = 0; second < 30; second++) settings.noteTold(['1', '2']);
  assert.deepEqual([settings.now().told, tries], [['1', '2'], 1]);
  isFull = false;
  t.mock.timers.tick(60e3);
  assert.deepEqual(kept.told, ['1', '2']);
  // Settings were restored meanwhile: what waited must not come after them.
  isFull = true;
  settings.noteTold(['1']);
  settings.leave();
  isFull = false;
  t.mock.timers.tick(600e3);
  assert.deepEqual(kept.told, ['1', '2']);
});

test('what was found out about one\'s own effects is a note, and what somebody changes is not', () => {
  const said = [];
  const book = openBook(
    {
      groups: { groups: [], suggested: true },
      profiles: [{ id: 'p-1', name: 'Slow', effect: 'candles', params: {}, flashes: false }],
      recipes: [{ id: 'r-1', name: 'Lake', layers: [{ block: 'rings' }], flashes: true }],
    },
    { find, shows, save: what => said.push(`save ${what}`), note: what => said.push(`note ${what}`) },
  );
  book.forgetMeasured();
  assert.deepEqual([...book.profiles(), ...book.recipes()].filter(one => 'flashes' in one), []);
  book.flashesAfterAll('p-1');
  book.flashesAfterAll('r-1');
  assert.deepEqual(said.splice(0), ['note profiles', 'note recipes', 'note profiles', 'note recipes']);
  book.saveProfile({ id: 'p-1', name: 'Slower' });
  assert.deepEqual(said, ['save profiles']);
});

test('what another program holds for a moment is saved soon, and what cannot be saved is not tried all the time', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  t.mock.method(console, 'log', () => {});
  let isHeld = true, tries = 0;
  const { tryIt, isMissing } = openSaveWithRetry(() => {
    tries++;
    if (isHeld) throw new Error('another program holds it');
  });
  const wait = seconds => {
    for (let i = 0; i < seconds; i++) t.mock.timers.tick(1000);
  };
  tryIt();
  isHeld = false;
  wait(3);
  assert.deepEqual([tries, isMissing()], [2, false]);
  isHeld = true;
  tryIt();
  wait(600);
  assert.ok(tries < 16, `${tries} times`);
  isHeld = false;
  wait(60);
  assert.equal(isMissing(), false);
});
