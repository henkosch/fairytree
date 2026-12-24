import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { after } from 'node:test';
import { pathToFileURL } from 'node:url';
import { now } from '../shared/node/clock.js';
import { hide, log, logTo, recentLog } from '../shared/node/log.js';
import { openCurrentShow } from '../server/playback/current-show.js';
import { find } from '../effects/engine/catalogue/catalogue.js';
import { NotSaved, openStore } from '../server/storage/store.js';
import { endAt } from './help/end-at.js';

const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), 'tree-store-'));
after(() => fs.rmSync(ROOT, { recursive: true, force: true }));
let count = 0;
const fresh = () => path.join(ROOT, String(++count));
const known = id => ({ id, effect: { id, defaults: {} }, params: {} });

test('a new folder is empty, and reading does not change that', () => {
  const folder = fresh();
  const store = openStore(folder);
  assert.deepEqual(store.read('strings'), []);
  assert.equal(store.read('layout'), null);
  assert.equal(store.read('favourites').rotate, false);
  assert.ok(!fs.existsSync(folder));
});

test('a damaged file gives way to the copy before it, and is kept for its owner', () => {
  const folder = fresh();
  const store = openStore(folder);
  const file = path.join(folder, 'strings.json');
  store.write('strings', [{ name: 'one' }]);
  store.write('strings', [{ name: 'two' }]);
  assert.deepEqual(JSON.parse(fs.readFileSync(file + '.bak', 'utf8')), [{ name: 'one' }]);
  for (const damage of ['', '[{"name": "tw', '{"not": "a list"}', 'null', '[null]', '\0\0\0\0']) {
    fs.writeFileSync(file, damage);
    assert.deepEqual(store.read('strings'), [{ name: 'one' }], JSON.stringify(damage));
    assert.equal(fs.readFileSync(file + '.damaged', 'utf8'), damage);
    assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')), [{ name: 'one' }], 'whole again');
  }
  fs.writeFileSync(file, '[');
  fs.writeFileSync(file + '.bak', '[');
  assert.deepEqual(store.read('strings'), []);
});

test('a file that is just being written by an editor is not taken for a damaged one', t => {
  const folder = fresh();
  const store = openStore(folder);
  const real = fs.readFileSync;
  store.write('strings', [{ name: 'one' }]);
  store.write('strings', [{ name: 'two' }]);
  let half = true;
  t.mock.method(fs, 'readFileSync', (file, ...how) => {
    if (half && String(file).endsWith('strings.json')) {
      half = false;
      return '[{"na';
    }
    return real(file, ...how);
  });
  assert.deepEqual(store.read('strings'), [{ name: 'two' }]);
  assert.deepEqual(fs.readdirSync(folder).sort(), ['strings.json', 'strings.json.bak']);
});

test('a disk that is full, or takes only a few bytes at a time, never costs a setting', t => {
  const folder = fresh();
  const store = openStore(folder);
  const files = () => fs.readdirSync(folder).sort();
  const text = name => fs.readFileSync(path.join(folder, name), 'utf8');
  store.write('strings', [{ name: 'one' }]);
  store.write('strings', [{ name: 'two' }]);
  const before = [text('strings.json'), text('strings.json.bak')];
  const real = fs.writeSync;
  let room = 5;
  const disk = t.mock.method(fs, 'writeSync', (fd, data, from, length) => {
    if (!room) throw Object.assign(new Error('no space left'), { code: 'ENOSPC' });
    const some = Math.min(3, length, room);
    room -= some;
    return real(fd, data, from, some);
  });
  assert.throws(() => store.write('strings', [{ name: 'three' }]), /no space/);
  assert.deepEqual([text('strings.json'), text('strings.json.bak')], before);
  assert.deepEqual(files(), ['strings.json', 'strings.json.bak']);
  room = 1e6;
  store.write('strings', [{ name: 'three' }]);
  assert.ok(disk.mock.callCount() > 10);
  assert.deepEqual(store.read('strings'), [{ name: 'three' }]);
  assert.deepEqual(JSON.parse(text('strings.json.bak')), [{ name: 'two' }]);
  disk.mock.restore();
  // A damaged file does not take the place of a good copy either.
  fs.writeFileSync(path.join(folder, 'strings.json'), '[{"na');
  store.write('strings', [{ name: 'four' }]);
  assert.deepEqual(JSON.parse(text('strings.json.bak')), [{ name: 'two' }]);
});

test('damaged settings never bring back an older password, or none', () => {
  const folder = fresh();
  const store = openStore(folder);
  const file = path.join(folder, 'settings.json');
  assert.deepEqual(store.read('settings'), {});
  store.write('settings', {});
  store.write('settings', { password: 'old' });
  store.write('settings', { password: 'new' });
  assert.ok(!fs.readdirSync(folder).some(f => fs.readFileSync(path.join(folder, f), 'utf8').includes('old')));
  for (const damage of [() => fs.writeFileSync(file, '{'), () => fs.rmSync(file)]) {
    damage();
    assert.deepEqual(store.read('settings'), { password: 'new' });
  }
  fs.writeFileSync(file, '{');
  fs.writeFileSync(file + '.bak', '');
  assert.throws(() => store.read('settings'), /settings\.json is damaged/);
  fs.rmSync(file);
  assert.throws(() => store.read('settings'), /settings\.json is damaged/);
  if (process.platform !== 'win32') {
    store.write('settings', {});
    for (const f of [file, file + '.bak']) assert.equal(fs.statSync(f).mode & 0o777, 0o600);
  }
});

/** All files in a folder, with what is in them. */
const contents = folder => Object.fromEntries(
  fs.readdirSync(folder).filter(name => fs.statSync(path.join(folder, name)).isFile())
    .map(name => [name, fs.readFileSync(path.join(folder, name), 'utf8')]),
);
const BRIGHT = { brightness: 100, flashing: true }, DIM = { brightness: 20, flashing: false };

test('settings that could not be saved do not hold after a restart either, whichever file is in the way', () => {
  const alone = store => store.write('settings', BRIGHT);
  const together = store => store.writeAll([store.asChange('look', { fir: 'slim' }), store.asChange('settings', BRIGHT)]);
  const ways = {
    'settings.json.bak.tmp': alone,
    'settings.json.tmp': alone,
    'settings.json.bak.next': together,
    'settings.json.next': together,
    'together.json.tmp': together,
  };
  for (const [inTheWay, save] of Object.entries(ways)) {
    for (const before of [null, DIM]) {
      const folder = fresh(), what = `${inTheWay}, ${before ? 'with settings' : 'an empty folder'}`;
      if (before) openStore(folder).write('settings', before);
      // Nothing can be written over a folder, just as on a full disk.
      fs.mkdirSync(path.join(folder, inTheWay), { recursive: true });
      const found = contents(folder);
      assert.throws(() => save(openStore(folder)), NotSaved, what);
      assert.deepEqual(contents(folder), found, what);
      assert.deepEqual(openStore(folder).read('settings'), before ?? {}, what);
    }
  }
});

test('if only settings.json is held, its copy is as it was, too', () => {
  for (const before of [null, DIM]) {
    const folder = fresh(), store = openStore(folder);
    store.write('look', { fir: 'spruce' });
    if (before) store.write('settings', before);
    const found = contents(folder), letGo = hold(name => name.endsWith('/settings.json'));
    try {
      assert.throws(() => store.write('settings', BRIGHT), NotSaved);
    } finally {
      letGo();
    }
    assert.deepEqual(contents(folder), found);
  }
});

test('the copy of the settings waits for its place, and is no older all the same', () => {
  const folder = fresh(), store = openStore(folder);
  store.write('settings', { password: 'old' });
  const letGo = hold(name => name.endsWith('/settings.json.bak'));
  try {
    store.writeAll([store.asChange('settings', { password: 'new' })]);
    fs.writeFileSync(path.join(folder, 'settings.json'), '{');
    assert.deepEqual(openStore(folder).read('settings'), { password: 'new' });
  } finally {
    letGo();
  }
  store.write('settings', { password: 'newest' });
  fs.writeFileSync(path.join(folder, 'settings.json'), '{');
  assert.deepEqual(openStore(folder).read('settings'), { password: 'newest' }, 'what waited does not come after it');
});

/** A home whose first tree gives a string to the second: before, moved, and the changes that belong together. */
function moving(folder) {
  const store = openStore(folder);
  const second = store.inside('trees/2');
  const read = () => [store.read('strings'), store.read('layout'), second.read('strings'), second.read('layout')];
  const layout = strings => ({ strings: Array.from({ length: strings }, (_, i) => ({ points: [[i, 0, 0]] })) });
  const before = [[{ id: 'a' }, { id: 'b' }], layout(2), [{ id: 'c' }], layout(1)];
  const moved = [[{ id: 'a' }], layout(1), [{ id: 'c' }, { id: 'b' }], layout(2)];
  const changes = ([ours, our, theirs, their]) => [
    store.asChange('strings', ours),
    store.asChange('layout', our),
    second.asChange('strings', theirs),
    second.asChange('layout', their),
  ];
  store.writeAll(changes(before));
  return { store, second, read, before, moved, move: () => store.writeAll(changes(moved)) };
}
const leftovers = folder =>
  fs.readdirSync(folder, { recursive: true }).filter(name => /\.(next2?|tmp)$|together/.test(name));

test('files that belong together are written all, or none of them', () => {
  const folder = fresh();
  const { read, before, moved, move } = moving(folder);
  assert.deepEqual([read(), leftovers(folder)], [before, []]);
  // Nothing can be written over a folder, just as on a full disk.
  const blocked = ['strings', 'trees/2/layout'].map(name => name + '.json.next');
  for (const name of [...blocked, 'trees/2/strings.json.bak.tmp', 'together.json.tmp']) {
    fs.mkdirSync(path.join(folder, name));
    assert.throws(move, undefined, name);
    assert.deepEqual(read(), before, name);
    assert.deepEqual(openStore(folder).inside('trees/2').read('strings'), before[2], 'after a restart, too');
    fs.rmdirSync(path.join(folder, name));
    assert.deepEqual(leftovers(folder), [], name);
  }
  move();
  assert.deepEqual([read(), leftovers(folder)], [moved, []]);
});

test('ended while files that belong together take their places: the next start does the rest', () => {
  for (const done of [0, 1, 3, 4]) {
    const folder = fresh();
    const { before, moved } = moving(folder);
    const names = ['strings', 'layout', 'trees/2/strings', 'trees/2/layout'].map(name => name + '.json');
    names.forEach((name, i) => {
      const file = path.join(folder, name) + (i < done ? '' : '.next');
      fs.writeFileSync(file, JSON.stringify(moved[i]));
    });
    const found = () => {
      const store = openStore(folder);
      const second = store.inside('trees/2');
      return [store.read('strings'), store.read('layout'), second.read('strings'), second.read('layout')];
    };
    if (!done) assert.deepEqual(found(), before, 'not decided yet');
    const moves = names.map(name => ({ from: name + '.next', to: name }));
    fs.writeFileSync(path.join(folder, 'together.json'), JSON.stringify(moves));
    assert.deepEqual([found(), leftovers(folder)], [moved, []], `${done} were in place`);
    assert.deepEqual(found(), moved);
  }
});

/** Until the function that is returned is called, some files are held by another program: Windows then lets
 * nothing take their place, nor delete them. `isHeld(name)` gets the last two parts of a path. */
function hold(isHeld) {
  const { renameSync, rmSync } = fs;
  const { wait } = Atomics;
  // Nobody lets go of it meanwhile, so there is nothing to wait for.
  Atomics.wait = () => 'timed-out';
  const check = file => {
    if (isHeld(file.split(path.sep).slice(-2).join('/'))) throw Object.assign(new Error('busy'), { code: 'EBUSY' });
  };
  fs.renameSync = (from, to) => {
    check(to);
    renameSync(from, to);
  };
  fs.rmSync = (file, how) => {
    check(file);
    rmSync(file, how);
  };
  return () => {
    Atomics.wait = wait;
    Object.assign(fs, { renameSync, rmSync });
  };
}
const THEIR_LAYOUT = name => name === '2/layout.json';

test('while somebody holds a file, everybody reads what is decided, also after a restart', () => {
  const folder = fresh();
  const { read, moved, move } = moving(folder);
  const letGo = hold(THEIR_LAYOUT);
  try {
    move();
    assert.deepEqual(read(), moved);
    assert.deepEqual(leftovers(folder).sort(), ['together.json', path.join('trees', '2', 'layout.json.next')]);
    const second = openStore(folder).inside('trees/2');
    assert.deepEqual([second.read('strings'), second.read('layout')], moved.slice(2), 'after a restart');
  } finally {
    letGo();
  }
  assert.deepEqual([read(), leftovers(folder)], [moved, []], 'the next one to ask puts it in its place');
});

test('a file that is to be gone is gone for everybody, also while somebody holds it, and comes back only anew', () => {
  const folder = fresh();
  const store = openStore(folder);
  store.write('look', { fir: 'spruce' });
  store.write('settings', { fps: 20 });
  const isThere = one => [one.has('look'), one.read('look'), one.read('settings').fps];
  const letGo = hold(name => name.endsWith('/look.json'));
  try {
    store.writeAll([store.asGone('look'), store.asChange('settings', { fps: 10 })]);
    assert.deepEqual(isThere(store), [false, null, 10]);
    assert.deepEqual(isThere(openStore(folder)), [false, null, 10], 'after a restart, too');
    assert.throws(() => store.write('look', { fir: 'slim' }), /another program holds it/);
  } finally {
    letGo();
  }
  assert.deepEqual([isThere(store), leftovers(folder)], [[false, null, 10], []]);
  store.write('look', { fir: 'slim' });
  assert.deepEqual(openStore(folder).read('look'), { fir: 'slim' });
});

test('what is in a folder is what is decided, also while somebody holds some of it', () => {
  const folder = fresh(), store = openStore(folder), names = ['old.js', 'same.js', 'gone.js'];
  assert.deepEqual(store.filesIn('effects'), {});
  store.writeAll(names.map(name => store.asText(`effects/${name}`, 'before')));
  const textsIn = one => Object.entries(one.filesIn('effects')).filter(([name]) => name.endsWith('.js'))
    .map(([name, place]) => [name, fs.readFileSync(place, 'utf8')]);
  const wanted = [['new.js', 'now'], ['old.js', 'now'], ['same.js', 'before']];
  const letGo = hold(name => /^effects\/\w+\.js$/.test(name));
  try {
    const changes = [['gone.js', null], ['new.js', 'now'], ['old.js', 'now']];
    store.writeAll(changes.map(([name, text]) => store.asText(`effects/${name}`, text)));
    assert.equal(fs.readFileSync(path.join(folder, 'effects', 'old.js'), 'utf8'), 'before', 'it is really held');
    assert.deepEqual([textsIn(store), textsIn(openStore(folder))], [wanted, wanted]);
    store.writeAll([store.asText('effects/old.js', 'later')]);
    assert.equal(fs.readFileSync(path.join(folder, 'effects', 'old.js.bak'), 'utf8'), 'now');
  } finally {
    letGo();
  }
  assert.deepEqual(textsIn(store), wanted.map(([name, text]) => [name, name === 'old.js' ? 'later' : text]));
  assert.deepEqual(leftovers(folder), []);
});

test('what was decided once is never done again, also if its list could not be deleted for a while', () => {
  const folder = fresh();
  const effect = path.join(folder, 'effects', 'snow.js');
  const store = openStore(folder);
  store.write('look', { fir: 'spruce' });
  store.writeAll([store.asText('effects/snow.js', 'old')]);
  const { rmSync } = fs;
  fs.rmSync = (file, how) => {
    if (file.endsWith('together.json')) throw Object.assign(new Error('busy'), { code: 'EBUSY' });
    rmSync(file, how);
  };
  try {
    store.writeAll([store.asGone('look'), store.asText('effects/snow.js', null), store.asChange('settings', { fps: 10 })]);
    assert.deepEqual([store.has('look'), fs.existsSync(effect)], [false, false]);
    assert.equal(fs.readFileSync(effect + '.bak', 'utf8'), 'old');
    // The same as before, letter by letter, so nobody can tell it from what was to go.
    store.write('look', { fir: 'spruce' });
    store.write('settings', { fps: 25 });
    fs.writeFileSync(effect, 'old');
    assert.ok(leftovers(folder).includes('together.json'), 'the list is still there');
    const isAsWritten = one => {
      const files = [one.read('look'), one.read('settings'), fs.readFileSync(effect, 'utf8')];
      assert.deepEqual(files, [{ fir: 'spruce' }, { fps: 25 }, 'old']);
    };
    isAsWritten(store);
    isAsWritten(openStore(folder));
    openStore(folder).write('mqtt', {});
    isAsWritten(openStore(folder));
  } finally {
    fs.rmSync = rmSync;
  }
  assert.deepEqual(openStore(folder).read('look'), { fir: 'spruce' });
  assert.deepEqual([fs.readFileSync(effect, 'utf8'), leftovers(folder)], ['old', []]);
});

test('a store that is only for now does not write any more after that, nor what is inside of it', () => {
  const store = openStore(fresh());
  let isNow = true;
  const mine = store.forNow(() => isNow);
  mine.write('look', { fir: 'spruce' });
  mine.inside('trees/2').write('look', { fir: 'slim' });
  isNow = false;
  assert.throws(() => mine.write('look', {}), NotSaved);
  assert.throws(() => mine.writeAll([mine.asChange('look', {})]), NotSaved);
  assert.throws(() => mine.inside('trees/2').write('look', {}), NotSaved);
  assert.deepEqual([mine.read('look'), store.inside('trees/2').read('look')], [{ fir: 'spruce' }, { fir: 'slim' }]);
  store.write('look', { fir: 'none' });
  assert.deepEqual(mine.read('look'), { fir: 'none' });
});

test('what is written by itself is not undone by what was decided before', () => {
  const folder = fresh();
  const { store, second, read, moved, move } = moving(folder);
  const letGo = hold(THEIR_LAYOUT);
  try {
    move();
    assert.throws(() => second.write('layout', null), /another program holds it/);
    assert.deepEqual(read(), moved, 'an error changes nothing');
    store.write('look', { fir: 'spruce' });
  } finally {
    letGo();
  }
  second.write('layout', null);
  assert.equal(openStore(folder).inside('trees/2').read('layout'), null);
});

/** The same home, and `again()`: a second save, of our two files only. `later` is what holds after it. */
function twice(folder) {
  const home = moving(folder);
  const [ours, our, theirs, their] = home.moved;
  const later = [[{ id: 'a', name: 'x' }], { ...our, trunk: [1, 1] }, theirs, their];
  const { store } = home;
  const again = () => store.writeAll([store.asChange('strings', later[0]), store.asChange('layout', later[1])]);
  assert.notDeepEqual(ours, later[0]);
  return { ...home, later, again };
}
const afterRestart = folder => {
  const store = openStore(folder);
  const second = store.inside('trees/2');
  return [store.read('strings'), store.read('layout'), second.read('strings'), second.read('layout')];
};

test('a second save while something still waits from the first: both hold after a restart', () => {
  const folder = fresh();
  const { move, again, read, later } = twice(folder);
  const letGo = hold(THEIR_LAYOUT);
  try {
    move();
    again();
    assert.deepEqual([read(), afterRestart(folder)], [later, later]);
  } finally {
    letGo();
  }
  assert.deepEqual([afterRestart(folder), leftovers(folder)], [later, []]);
});

test('a second save of a file that still waits: the newest counts, or on a full disk the one before', t => {
  const WRITES = 5; // two copies, two new files, the list
  for (let room = 0; room <= WRITES; room++) {
    const folder = fresh();
    const { second, move, read, moved } = moving(folder);
    const other = { ...moved[3], trunk: [7, 7] };
    const letGo = hold(THEIR_LAYOUT);
    const { writeFileSync } = fs;
    let writes = 0;
    try {
      move();
      const disk = t.mock.method(fs, 'writeFileSync', (file, ...rest) => {
        if (++writes > room) throw new Error('no space left');
        return writeFileSync(file, ...rest);
      });
      const save = () => second.writeAll([second.asChange('strings', []), second.asChange('layout', other)]);
      if (room < WRITES) assert.throws(save, /no space/);
      else save();
      disk.mock.restore();
      const expected = room < WRITES ? moved : [...moved.slice(0, 2), [], other];
      assert.deepEqual([read(), afterRestart(folder)], [expected, expected], `room for ${room}`);
    } finally {
      letGo();
    }
    assert.deepEqual([read().length, leftovers(folder)], [4, []]);
  }
});

test('a list that somebody holds does no harm, now or at the next start', () => {
  const folder = fresh();
  const { move, again, read, before, moved, later } = twice(folder);
  const isList = name => name.endsWith('/together.json');
  const letGo = hold(isList);
  try {
    assert.throws(move, /busy/, 'it cannot be written either');
    assert.deepEqual([read(), leftovers(folder)], [before, []]);
  } finally {
    letGo();
  }
  const { rmSync } = fs;
  fs.rmSync = (file, how) => {
    if (isList(file.replaceAll(path.sep, '/'))) throw Object.assign(new Error('busy'), { code: 'EBUSY' });
    rmSync(file, how);
  };
  try {
    move();
    assert.deepEqual([read(), afterRestart(folder), leftovers(folder)], [moved, moved, ['together.json']]);
    again();
    assert.deepEqual([read(), afterRestart(folder)], [later, later]);
  } finally {
    fs.rmSync = rmSync;
  }
  assert.deepEqual([afterRestart(folder), leftovers(folder)], [later, []]);
});

/** Hundreds of files: waiting for the disk each time would take half a minute. */
const neverWaitForDisk = t => t.mock.method(fs, 'fsyncSync', () => {});
/** Ends `save(home)` at each of its file operations in turn. `prepare(home)` comes before it, and returns what
 * is to be done before the restart. Then either nothing has changed, or everything is as in `home[wanted]`. */
function alwaysAllOrNone(wanted, save, prepare = () => {}) {
  const seen = [];
  for (let number = 1; ; number++) {
    const folder = fresh();
    const home = twice(folder);
    const tidy = prepare(home);
    const before = home.read();
    const isEnded = endAt(number, () => save(home));
    tidy?.();
    const found = afterRestart(folder);
    const isNone = JSON.stringify(found) === JSON.stringify(before);
    if (!isNone) assert.deepEqual(found, home[wanted], `ended at ${number}`);
    assert.deepEqual(afterRestart(folder), found, 'and after another one');
    assert.ok(!leftovers(folder).includes('together.json'));
    seen.push(isNone ? 'none' : 'all');
    if (!isEnded) break;
  }
  assert.ok(seen.length > 20 && seen[0] === 'none' && seen.at(-1) === 'all', seen.join());
  assert.equal(seen.lastIndexOf('none') + 1, seen.indexOf('all'), 'one moment decides');
}

test('ended at any of its file operations, a save of two trees holds as a whole or not at all', t => {
  neverWaitForDisk(t);
  alwaysAllOrNone('moved', home => home.move());
});

test('the same with something waiting from the save before, or with its list left over', t => {
  neverWaitForDisk(t);
  alwaysAllOrNone(
    'later',
    home => home.again(),
    home => {
      const letGo = hold(THEIR_LAYOUT);
      home.move();
      return letGo;
    },
  );
  alwaysAllOrNone(
    'later',
    home => home.again(),
    home => {
      const { rmSync } = fs;
      fs.rmSync = (file, how) => {
        if (!file.endsWith('together.json')) rmSync(file, how);
        else throw Object.assign(new Error('busy'), { code: 'EBUSY' });
      };
      home.move();
      fs.rmSync = rmSync;
    },
  );
});

/** A disk that keeps names in a folder only when it is told to, as some file systems do. `unsafe` are the changes
 * that a power cut could undo: { name, how }. `canSync`: false on one that cannot even be told. */
function lazyDisk(t, folder, { canSync = true } = {}) {
  const platform = Object.getOwnPropertyDescriptor(process, 'platform');
  Object.defineProperty(process, 'platform', { ...platform, value: 'linux' });
  t.after(() => Object.defineProperty(process, 'platform', platform));
  const real = { ...fs };
  const nameOf = file => path.relative(folder, file).replaceAll('\\', '/');
  const disk = { unsafe: [], before: () => {} };
  const change = (name, how) => {
    disk.before(name, how, disk.unsafe);
    disk.unsafe.push({ name, how });
  };
  const folders = new Map(); // opened folders, which Windows does not have: a made-up number -> the folder
  t.mock.method(fs, 'openSync', (file, how, ...rest) => {
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) {
      if (!canSync) throw Object.assign(new Error('no'), { code: 'EINVAL' });
      folders.set(-1 - folders.size, nameOf(file));
      return -folders.size;
    }
    if (how === 'w' && !fs.existsSync(file)) change(nameOf(file), 'made');
    return real.openSync(file, how, ...rest);
  });
  t.mock.method(fs, 'fsyncSync', opened => {
    if (!folders.has(opened)) return real.fsyncSync(opened);
    const safe = folders.get(opened) || '.';
    disk.unsafe = disk.unsafe.filter(({ name }) => path.posix.dirname(name) !== safe);
    return undefined;
  });
  t.mock.method(fs, 'closeSync', opened => folders.has(opened) || real.closeSync(opened));
  t.mock.method(fs, 'renameSync', (from, to) => {
    change(nameOf(to), 'in its place');
    real.renameSync(from, to);
  });
  t.mock.method(fs, 'rmSync', (file, how) => {
    if (fs.existsSync(file)) change(nameOf(file), 'gone');
    real.rmSync(file, how);
  });
  return disk;
}

test('each step of a save is safe on the disk before the next one relies on it', t => {
  const folder = fresh();
  const { move, read, later, again } = twice(folder);
  const disk = lazyDisk(t, folder);
  const steps = [];
  disk.before = (name, how, unsafe) => {
    if (name !== 'together.json') return;
    steps.push(how);
    // Before it decides all new files are there; before it goes they are in their places.
    const [relies, on] = how === 'gone' ? ['in its place', /./] : ['made', /\.next$/];
    assert.deepEqual(unsafe.filter(one => one.how === relies && on.test(one.name)), [], how);
  };
  for (const save of [move, again]) {
    save();
    assert.deepEqual(disk.unsafe.filter(({ how }) => how !== 'made'), [], 'nothing of it can be undone');
  }
  assert.deepEqual(steps, ['in its place', 'gone', 'in its place', 'gone']);
  assert.deepEqual(read(), later);
});

test('a disk that cannot keep folders safe does no harm', t => {
  const folder = fresh();
  const { move, read, moved } = moving(folder);
  lazyDisk(t, folder, { canSync: false });
  move();
  assert.deepEqual([read(), leftovers(folder)], [moved, []]);
});

test('a file that cannot even be read for a moment is waited for, and never taken for a damaged one', t => {
  const folder = fresh();
  const store = openStore(folder);
  store.write('strings', [{ name: 'one' }]);
  store.write('strings', [{ name: 'two' }]);
  const { readFileSync } = fs;
  let tries = 0;
  t.mock.method(Atomics, 'wait', () => 'timed-out');
  t.mock.method(fs, 'readFileSync', (file, ...how) => {
    if (String(file).endsWith('strings.json') && tries-- > 0) throw Object.assign(new Error('busy'), { code: 'EBUSY' });
    return readFileSync(file, ...how);
  });
  tries = 20;
  assert.deepEqual(store.read('strings'), [{ name: 'two' }]);
  tries = Infinity;
  assert.deepEqual(store.read('strings'), [{ name: 'two' }], 'if it takes too long, what was known last');
  assert.deepEqual(openStore(folder).read('strings'), [{ name: 'one' }], 'or the copy, at a start');
  tries = 0;
  assert.deepEqual(store.read('strings'), [{ name: 'two' }], 'nothing was repaired meanwhile');
  assert.deepEqual(fs.readdirSync(folder).sort(), ['strings.json', 'strings.json.bak']);
});

test('a damaged together.json is put aside, and said once', () => {
  for (const damage of ['[{"from', '{}', '["strings.json"]', 'null']) {
    const folder = fresh();
    openStore(folder).write('strings', [{ name: 'one' }]);
    fs.writeFileSync(path.join(folder, 'together.json'), damage);
    const store = openStore(folder);
    assert.deepEqual(fs.readdirSync(folder).sort(), ['strings.json', 'together.json.damaged']);
    store.writeAll([store.asChange('strings', [{ name: 'two' }])]);
    assert.deepEqual(openStore(folder).read('strings'), [{ name: 'two' }]);
  }
});

test('a forgotten layout stays forgotten', () => {
  const store = openStore(fresh());
  store.write('layout', { strings: [{ points: [[0, 0, 0]] }] });
  store.write('layout', null);
  assert.equal(store.read('layout'), null);
});

test('the show survives a restart, and goes on where it was', () => {
  const store = openStore(fresh());
  assert.equal(openCurrentShow(store, known).get().id, 'blades', 'a tree that was never told plays something');
  store.write('show', { id: 'aurora', params: { speed: 2 }, since: new Date(Date.now() - 60000).toISOString() });
  const show = openCurrentShow(store, known);
  const { id, params, start } = show.forPlayers();
  assert.equal(id, 'aurora');
  assert.deepEqual(params, { speed: 2 });
  assert.ok(Math.abs(now() - start - 60) < 1);
  assert.equal(openCurrentShow(store, one => one !== 'aurora' && known(one)).get().id, 'blades', 'an effect that is gone');
  store.write('show', {
    id: 'aurora',
    params: { mint_s: 6 },
    since: new Date().toISOString(),
    last: { id: 'planes', params: { colors_1: [1, 2, 3] } },
  });
  const later = openCurrentShow(store, find);
  // Settings that were renamed since.
  assert.deepEqual(later.get().params, { low_s: 6 });
  assert.deepEqual(later.last().params, { colour_1: [1, 2, 3] });
});

test('tuning keeps the start, and is saved a moment later', () => {
  const store = openStore(fresh());
  const show = openCurrentShow(store, known);
  show.set('aurora');
  const { start } = show.forPlayers();
  const { since } = show.get();
  show.set('aurora', { speed: 3 });
  assert.equal(show.forPlayers().start, start);
  assert.equal(show.get().since, since);
  assert.deepEqual(store.read('show').params, {});
  show.close();
  assert.deepEqual(store.read('show').params, { speed: 3 });
  show.set(null);
  assert.equal(openCurrentShow(store, known).get().id, null, 'lights off stays off');
});

test('a wrong computer clock does not move the show', t => {
  const store = openStore(fresh());
  const show = openCurrentShow(store, known);
  show.set('aurora');
  const { start } = show.forPlayers();
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() - 1e9 });
  assert.equal(show.forPlayers().start, start);
  // A restart with a clock that is behind: the show starts now, not in the future.
  assert.ok(openCurrentShow(store, known).forPlayers().start <= now());
});

test('the log holds nothing private, wherever it is read', t => {
  const folder = fresh();
  logTo(path.join(folder, 'log.txt'));
  const onConsole = t.mock.method(console, 'log', () => {});
  // Nobody has said yet what is private.
  log('looks at 192.0.2.9 for AA:BB:CC:DD:EE:01 or aabbccddee02');
  hide(['tree.home', '0A:02', undefined]);
  hide(['192.0.2.7', 'pi', 'localhost']); // what was hidden before stays hidden
  const file = path.join(import.meta.dirname, 'x.js');
  log(
    'at tree.home and 192.0.2.7, device AA:BB:CC:DD:EE:FF, string 0A:02 or 0a:02 in',
    path.join(os.homedir(), 'tree'),
    pathToFileURL(path.join(os.homedir(), 'tree')).href,
  );
  log(`Error: at draw (${pathToFileURL(file).href}:3:5) at ${file}`);
  log('a pin is no secret, and neither is localhost, nor aurora_0A:021');
  const said = onConsole.mock.calls.map(({ arguments: [line] }) => line).join('\n');
  const texts = { said, written: fs.readFileSync(path.join(folder, 'log.txt'), 'utf8'), kept: recentLog() };
  for (const [where, text] of Object.entries(texts)) {
    assert.match(text, /draw \(\.\/tests\/x\.js:3:5\)/, "the program's own files are still named");
    assert.match(text, /a pin is no secret, and neither is localhost, nor aurora_0A:021/);
    assert.ok(!text.includes(pathToFileURL(os.homedir()).href), where);
    for (const secret of ['tree.home', '192.0.2', 'AA:BB', 'aabbcc', ' 0A:02', '0a:02', os.homedir()])
      assert.ok(!text.includes(secret), `${where}: ${secret}`);
  }
});
