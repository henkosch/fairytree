/* What somebody writes is kept in the browser (frontend/own/works.js):
 * whatever other tabs do, however little room there is, and without running
 * anything by itself that is not known to be good. */
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  dropWork,
  endedBadly,
  fileName,
  isHomeless,
  keepWork,
  starting,
  wentWell,
  works,
} from '../../frontend/own/works.js';

/** A browser's storage for one test: { stored, room }. What it holds, and how many letters fit. */
function openStorage(t, content = {}) {
  const storage = { stored: JSON.stringify(content), room: Infinity };
  globalThis.localStorage = {
    getItem: () => storage.stored,
    setItem(name, text) {
      if (text.length > storage.room) throw new Error('full');
      storage.stored = text;
    },
  };
  t.after(() => {
    storage.room = Infinity;
    for (const { key } of works()) dropWork(key);
    delete globalThis.localStorage;
  });
  return storage;
}
const work = (key, text = 'text', more = {}) => ({ key, name: key.toUpperCase(), text, trusted: true, ...more });
const textOf = key => works().find(one => one.key === key)?.text;

test('a program runs by itself only if it is known to be trusted', t => {
  openStorage(t, {
    works: [
      { key: 'a', text: '1', trusted: true },
      { key: 'b', text: '2' },
      { key: 'c', text: '3', trusted: 'yes' },
      // As the flag was called before.
      { key: 'd', text: '4', mine: true },
      { key: 'e', text: '5', mine: false },
      { key: 'f', text: '6', mine: true, trusted: false },
    ],
  });
  const trusted = () =>
    works()
      .filter(one => one.trusted)
      .map(one => one.key);
  assert.deepEqual(trusted(), ['a', 'd']);
  assert.equal(keepWork({ key: 'g', name: 'From elsewhere', text: '7' }), true);
  assert.deepEqual(trusted(), ['a', 'd'], 'the new one is not, and the old ones still are');
});

test('a program from before is kept to the letter, whatever became of the helpers it uses', t => {
  const text = "import { geo, dist3 } from 'magic-fairy-tree';\n// place[4]\n";
  const before = { key: 'old', name: 'Régi', text, mine: true, own: 'its first code' };
  const storage = openStorage(t, { works: [before, { key: 'b', name: 'B', text: '2', mine: false }] });
  const [old] = works();
  assert.equal(old.text, text);
  keepWork(work('new'));
  keepWork(old);
  const kept = JSON.parse(storage.stored).works.find(one => one.key === 'old');
  assert.equal(kept.text, text);
  assert.equal(kept.own, 'its first code');
  assert.equal(kept.trusted, true);
});

// ------------------------------------------------------------ two tabs
test('one change after the other goes to the same place', t => {
  openStorage(t);
  const mine = work('a');
  for (const text of ['1', '11', '111']) {
    mine.text = text;
    assert.equal(keepWork(mine), true, text);
  }
  assert.equal(works().length, 1);
  assert.equal(textOf('a'), '111');
});

test('two tabs with the same program: nothing is written over', t => {
  openStorage(t);
  const here = work('a', '1');
  keepWork(here);
  const [there] = works(); // the other tab opens it
  here.text = '11';
  keepWork(here);

  there.name = 'Two';
  assert.equal(keepWork(there), 'beside');
  assert.notEqual(there.key, 'a');
  assert.equal(textOf('a'), '11');
  assert.equal(textOf(there.key), '1');
  assert.deepEqual(
    works().map(one => one.key),
    [there.key, 'a'],
    'the latest first',
  );
  there.text = '2';
  assert.equal(keepWork(there), true, 'from now on it has its own place');
});

test('what another tab has deleted stays with whoever still works on it', t => {
  openStorage(t);
  const here = work('a');
  keepWork(here);
  dropWork('a');
  assert.equal(keepWork(here), true);
  assert.equal(works().length, 1);
});

test('a step of the tutorial keeps what stood there before it was set back', t => {
  openStorage(t);
  assert.equal(keepWork(work('lesson-1', 'first', { own: 'mine' })), true);
  assert.equal(works()[0].own, 'mine');
});

test('what is damaged in the storage is left out', t => {
  openStorage(t, { works: [5, null, { key: 'x' }] });
  assert.deepEqual(works(), []);
});

// ------------------------------------------------------------ no room
/** Counts who asks before the page is closed. */
function watchClosing(t) {
  const closing = { asks: 0 };
  globalThis.addEventListener = name => {
    if (name === 'beforeunload') closing.asks++;
  };
  globalThis.removeEventListener = () => {
    closing.asks = 0;
  };
  t.after(() => {
    delete globalThis.addEventListener;
    delete globalThis.removeEventListener;
  });
  return closing;
}

test('what the browser has no room for stays until the page is closed, and it asks before that', t => {
  const closing = watchClosing(t);
  const storage = openStorage(t);
  const one = work('a', 'x'.repeat(200));
  keepWork(one);
  storage.room = storage.stored.length + 10;
  one.text = 'x'.repeat(500);
  assert.equal(keepWork(one), false);
  assert.equal(textOf('a').length, 500, 'the newest version is in the list');
  assert.ok(isHomeless('a'));
  assert.ok(closing.asks > 0);
  assert.equal(keepWork(works()[0]), false, 'opened again it is still the same one');
  assert.equal(works().length, 1);
});

test('as soon as there is room everything is kept', t => {
  const closing = watchClosing(t);
  const storage = openStorage(t);
  const onDisk = () => JSON.parse(storage.stored).works.map(one => one.key);
  const one = work('a', 'x'.repeat(200));
  const two = work('b', 'y'.repeat(20));
  keepWork(one);
  storage.room = storage.stored.length + 10;
  one.text = 'x'.repeat(500);
  keepWork(one);
  assert.equal(keepWork(two), false);
  assert.deepEqual(onDisk(), ['a'], 'the version of a that fitted');

  one.text = 'short';
  assert.equal(keepWork(one), true);
  assert.deepEqual(onDisk(), ['a', 'b'], 'it takes the other one with it');
  assert.equal(closing.asks, 0);

  storage.room = 0;
  two.text += '!';
  assert.equal(keepWork(two), false);
  dropWork('a');
  assert.deepEqual(onDisk(), ['a', 'b'], 'nothing can be written, and nobody minds');
  storage.room = Infinity;
  dropWork('a');
  assert.deepEqual(onDisk(), ['b']);
  assert.equal(textOf('b').length, 21);
  assert.equal(isHomeless('b'), false);
});

// ------------------------------------------------------------ the page went down
test('a program that took the page down does not run by itself again', async t => {
  openStorage(t, { works: [work('b')] });
  // The page that ran it is gone, with all it knew; this one is loaded anew.
  const pageBefore = await import('../../frontend/own/works.js?gone');
  pageBefore.starting('b', { by: 'picture' });
  assert.equal(endedBadly('b'), true);
  wentWell();
  assert.equal(endedBadly('b'), true, 'an editor that started nothing takes nothing back');
});

test('one that an older version of the page has noted counts, too', t => {
  openStorage(t, { works: [work('a')], running: 'a' });
  assert.equal(endedBadly('a'), true);
});

test('while it runs it has not ended badly, whoever runs it', t => {
  const storage = openStorage(t, { works: [work('c')] });
  const isNoted = () => JSON.parse(storage.stored).running.includes('c');
  starting('c', { by: 'picture' });
  assert.equal(endedBadly('c'), false, 'its picture is only being made');
  starting('c', { by: 'replay' });
  wentWell('c', { by: 'picture' });
  assert.ok(isNoted(), 'the other one is still at it');
  wentWell('c', { by: 'replay' });
  assert.ok(!isNoted());
});

test('started by hand and gone well, it is good again; changed, it is another program', t => {
  openStorage(t, { works: [work('a', '1'), work('b', '2')], running: ['a', 'b'] });
  starting('a');
  wentWell();
  assert.equal(endedBadly('a'), false);
  assert.equal(endedBadly('b'), true, 'that says nothing about another one');
  keepWork(work('b', '2', { name: 'Another name' }));
  assert.equal(endedBadly('b'), true, 'another name is no other program');
  keepWork(work('b', '22'));
  assert.equal(endedBadly('b'), false);
});

test('a file gets a name that data/effects takes', () => {
  const names = {
    'Két veréb!': 'ket_vereb.js',
    'Bevezető, 3. lépés': 'bevezeto_3_lepes.js',
    '  ': 'my_effect.js',
    123: '123.js',
    ['x'.repeat(90)]: `${'x'.repeat(40)}.js`,
    '-own-': 'own.js',
  };
  for (const [name, file] of Object.entries(names)) assert.equal(fileName(name), file, name);
});
