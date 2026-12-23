import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { after } from 'node:test';
import { pathToFileURL } from 'node:url';
import { now } from '../common/clock.js';
import { hide, log, recentLog } from '../common/log.js';
import { openShow } from '../server/show.js';
import { find } from '../web/shared/catalogue.js';
import { takeOver } from '../server/former-version.js';
import { openStore } from '../server/store.js';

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

/** A home whose first tree gives a string to the second: before, moved, and the changes that belong together. */
function moving(folder) {
  const store = openStore(folder);
  const second = store.inside('trees/2');
  const read = () => [store.read('strings'), store.read('layout'), second.read('strings'), second.read('layout')];
  const layout = strings => ({ strings: Array.from({ length: strings }, (_, i) => ({ points: [[i, 0, 0]] })) });
  const before = [[{ id: 'a' }, { id: 'b' }], layout(2), [{ id: 'c' }], layout(1)];
  const moved = [[{ id: 'a' }], layout(1), [{ id: 'c' }, { id: 'b' }], layout(2)];
  const changes = ([ours, our, theirs, their]) => [
    store.change('strings', ours),
    store.change('layout', our),
    second.change('strings', theirs),
    second.change('layout', their),
  ];
  store.writeAll(changes(before));
  return { store, second, read, before, moved, move: () => store.writeAll(changes(moved)) };
}
const leftovers = folder =>
  fs.readdirSync(folder, { recursive: true }).filter(name => /\.(next|tmp)$|together/.test(name));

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
    fs.writeFileSync(path.join(folder, 'together.json'), JSON.stringify(names));
    assert.deepEqual([found(), leftovers(folder)], [moved, []], `${done} were in place`);
    assert.deepEqual(found(), moved);
  }
});

test('what is written later is not undone by files that still wait for their places', () => {
  const folder = fresh();
  const { store, read, moved, move } = moving(folder);
  const file = path.join(folder, 'strings.json');
  // Something is where the file should be, so it cannot be replaced now.
  const { renameSync } = fs;
  fs.renameSync = (from, to) => {
    if (to === file) throw Object.assign(new Error('busy'), { code: 'EBUSY' });
    renameSync(from, to);
  };
  try {
    move();
    assert.deepEqual(read().slice(1), moved.slice(1));
    assert.deepEqual(leftovers(folder).sort(), ['strings.json.next', 'together.json']);
  } finally {
    fs.renameSync = renameSync;
  }
  assert.deepEqual([read(), leftovers(folder)], [moved, []], 'the next one to ask puts it in its place');
  store.write('strings', []);
  assert.deepEqual(openStore(folder).read('strings'), []);
});

test('a forgotten layout stays forgotten', () => {
  const store = openStore(fresh());
  store.write('layout', { strings: [{ points: [[0, 0, 0]] }] });
  store.write('layout', null);
  assert.equal(store.read('layout'), null);
});

test('takes over the files of the old program once, and leaves them', () => {
  const from = fresh();
  const folder = fresh();
  const store = openStore(folder);
  fs.mkdirSync(path.join(from, 'web'), { recursive: true });
  const put = (file, text) => fs.writeFileSync(path.join(from, file), text);
  put('lamps.json', '{"lamps": [{"ip": "192.0.2.7", "id": "0a:01"}, {"ip": "192.0.2.8", "id": "0a:02"}]}');
  put('favourites.json', '{"favourites": ["candles", "aurora"], "rotate": true}');
  put('presets.json', '{"candles": {"count": 9}}');
  const points = Array.from({ length: 400 }, (_, i) => [i, 0, i]);
  put(path.join('web', 'ledmap.js'), `/* measured */\nexport default ${JSON.stringify({ measured: 'x', points })};\n`);
  takeOver(store, from);
  assert.deepEqual(store.read('strings')[1], {
    name: '',
    driver: 'govee',
    address: '192.0.2.8',
    id: '0a:02',
    leds: 200,
  });
  assert.deepEqual(store.read('favourites'), {
    groups: [{ id: 'favourites', shows: ['candles', 'aurora'] }],
    rotate: true,
  });
  assert.deepEqual(store.read('profiles'), [
    { id: 'p-candles', name: 'candles', effect: 'candles', params: { count: 9 } },
  ]);
  assert.deepEqual(
    store.read('layout').strings.map(s => s.points.length),
    [200, 200],
  );
  assert.equal(store.read('layout').strings[1].points[0][0], 200);
  assert.equal(fs.readdirSync(from).length, 4);
  store.write('strings', []);
  takeOver(store, from);
  assert.deepEqual(store.read('strings'), [], 'only once');
  // Nothing there, a damaged file, and a map before the first scan: no harm.
  const other = openStore(fresh());
  takeOver(other, fresh());
  put('lamps.json', '{');
  put(path.join('web', 'ledmap.js'), 'export default null;\n');
  takeOver(other, from);
  assert.ok(!other.has('strings'));
  assert.ok(!other.has('layout'));
  assert.ok(other.has('favourites'));
});

test('the show survives a restart, and goes on where it was', () => {
  const store = openStore(fresh());
  assert.equal(openShow(store, known).get().id, 'blades', 'a tree that was never told plays something');
  store.write('show', { id: 'aurora', params: { speed: 2 }, since: new Date(Date.now() - 60000).toISOString() });
  const show = openShow(store, known);
  const { id, params, start } = show.forPlayers();
  assert.equal(id, 'aurora');
  assert.deepEqual(params, { speed: 2 });
  assert.ok(Math.abs(now() - start - 60) < 1);
  assert.equal(openShow(store, one => one !== 'aurora' && known(one)).get().id, 'blades', 'an effect that is gone');
  store.write('show', {
    id: 'aurora',
    params: { mint_s: 6 },
    since: new Date().toISOString(),
    last: { id: 'planes', params: { colors_1: [1, 2, 3] } },
  });
  const later = openShow(store, find);
  // Settings that were renamed since.
  assert.deepEqual(later.get().params, { low_s: 6 });
  assert.deepEqual(later.last().params, { colour_1: [1, 2, 3] });
});

test('tuning keeps the start, and is saved a moment later', () => {
  const store = openStore(fresh());
  const show = openShow(store, known);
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
  assert.equal(openShow(store, known).get().id, null, 'lights off stays off');
});

test('a wrong computer clock does not move the show', t => {
  const store = openStore(fresh());
  const show = openShow(store, known);
  show.set('aurora');
  const { start } = show.forPlayers();
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() - 1e9 });
  assert.equal(show.forPlayers().start, start);
  // A restart with a clock that is behind: the show starts now, not in the future.
  assert.ok(openShow(store, known).forPlayers().start <= now());
});

test('the log for a bug report holds nothing private', () => {
  hide(['tree.home', '0A:02', undefined]);
  const file = path.join(import.meta.dirname, 'x.js');
  log(
    'at tree.home and 192.0.2.7, device AA:BB:CC:DD:EE:FF, string 0A:02 in',
    path.join(os.homedir(), 'tree'),
    pathToFileURL(path.join(os.homedir(), 'tree')).href,
  );
  log(`Error: at draw (${pathToFileURL(file).href}:3:5) at ${file}`);
  const text = recentLog();
  assert.match(text, /draw \(\.\/tests\/x\.js:3:5\)/, "the program's own files are still named");
  assert.ok(!text.includes(pathToFileURL(os.homedir()).href));
  for (const secret of ['tree.home', '192.0.2', 'AA:BB', '0A:02', os.homedir()])
    assert.ok(!text.includes(secret), secret);
  hide([]);
});
