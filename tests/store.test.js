import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { after } from 'node:test';
import { pathToFileURL } from 'node:url';
import { now } from '../common/clock.js';
import { hide, log, recentLog } from '../common/log.js';
import { openShow } from '../server/show.js';
import { find } from '../web/shared/catalogue.js';
import { openStore, takeOver } from '../server/store.js';

const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), 'tree-store-'));
after(() => fs.rmSync(ROOT, { recursive: true, force: true }));
let count = 0;
const fresh = () => path.join(ROOT, String(++count));
const known = id => ({ id, effect: { id, defaults: {} }, params: {} });

test('a new folder is empty, and reading does not change that', () => {
  const folder = fresh(), store = openStore(folder);
  assert.deepEqual(store.read('strings'), []);
  assert.equal(store.read('layout'), null);
  assert.equal(store.read('favourites').rotate, false);
  assert.ok(!fs.existsSync(folder));
});

test('a damaged file gives way to the copy before it, and is kept for its owner', () => {
  const folder = fresh(), store = openStore(folder), file = path.join(folder, 'strings.json');
  store.write('strings', [{ name: 'one' }]);
  store.write('strings', [{ name: 'two' }]);
  assert.deepEqual(JSON.parse(fs.readFileSync(file + '.bak', 'utf8')), [{ name: 'one' }]);
  for (const damage of ['', '[{"name": "tw', '{"not": "a list"}', 'null', '[null]', '\0\0\0\0']) {
    fs.writeFileSync(file, damage);
    assert.deepEqual(store.read('strings'), [{ name: 'one' }], JSON.stringify(damage));
    assert.equal(fs.readFileSync(file + '.damaged', 'utf8'), damage);
    assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')), [{ name: 'one' }], 'whole again');
  }
  fs.writeFileSync(file, '['); fs.writeFileSync(file + '.bak', '[');
  assert.deepEqual(store.read('strings'), []);
});

test('a file that is just being written by an editor is not taken for a damaged one', t => {
  const folder = fresh(), store = openStore(folder), real = fs.readFileSync;
  store.write('strings', [{ name: 'one' }]);
  store.write('strings', [{ name: 'two' }]);
  let half = true;
  t.mock.method(fs, 'readFileSync', (file, ...how) => { if (half && String(file).endsWith('strings.json')) { half = false; return '[{"na'; } return real(file, ...how); });
  assert.deepEqual(store.read('strings'), [{ name: 'two' }]);
  assert.deepEqual(fs.readdirSync(folder).sort(), ['strings.json', 'strings.json.bak']);
});

test('a disk that is full, or takes only a few bytes at a time, never costs a setting', t => {
  const folder = fresh(), store = openStore(folder), files = () => fs.readdirSync(folder).sort(), text = name => fs.readFileSync(path.join(folder, name), 'utf8');
  store.write('strings', [{ name: 'one' }]);
  store.write('strings', [{ name: 'two' }]);
  const before = [text('strings.json'), text('strings.json.bak')], real = fs.writeSync;
  let room = 5;
  const disk = t.mock.method(fs, 'writeSync', (fd, data, from, length) => {
    if (!room) throw Object.assign(new Error('no space left'), { code: 'ENOSPC' });
    const some = Math.min(3, length, room); room -= some;
    return real(fd, data, from, some);
  });
  assert.throws(() => store.write('strings', [{ name: 'three' }]), /no space/);
  assert.deepEqual([text('strings.json'), text('strings.json.bak')], before);
  assert.deepEqual(files(), ['strings.json', 'strings.json.bak']);
  room = 1e6;
  store.write('strings', [{ name: 'three' }]);
  assert.ok(disk.mock.callCount() > 10);
  assert.deepEqual([store.read('strings'), JSON.parse(text('strings.json.bak'))], [[{ name: 'three' }], [{ name: 'two' }]]);
  disk.mock.restore();
  // A damaged file does not take the place of a good copy either.
  fs.writeFileSync(path.join(folder, 'strings.json'), '[{"na');
  store.write('strings', [{ name: 'four' }]);
  assert.deepEqual(JSON.parse(text('strings.json.bak')), [{ name: 'two' }]);
});

test('damaged settings never bring back an older password, or none', () => {
  const folder = fresh(), store = openStore(folder), file = path.join(folder, 'settings.json');
  assert.deepEqual(store.read('settings'), {});
  store.write('settings', {});
  store.write('settings', { password: 'old' });
  store.write('settings', { password: 'new' });
  assert.ok(!fs.readdirSync(folder).some(f => fs.readFileSync(path.join(folder, f), 'utf8').includes('old')));
  for (const damage of [() => fs.writeFileSync(file, '{'), () => fs.rmSync(file)]) { damage(); assert.deepEqual(store.read('settings'), { password: 'new' }); }
  fs.writeFileSync(file, '{'); fs.writeFileSync(file + '.bak', '');
  assert.throws(() => store.read('settings'), /settings\.json is damaged/);
  fs.rmSync(file);
  assert.throws(() => store.read('settings'), /settings\.json is damaged/);
  if (process.platform !== 'win32') { store.write('settings', {}); for (const f of [file, file + '.bak']) assert.equal(fs.statSync(f).mode & 0o777, 0o600); }
});

test('a forgotten layout stays forgotten', () => {
  const store = openStore(fresh());
  store.write('layout', { strings: [{ points: [[0, 0, 0]] }] });
  store.write('layout', null);
  assert.equal(store.read('layout'), null);
});

test('killed while saving, every time: the settings are whole', async () => {
  const folder = fresh(), size = 200000;
  const program = `import { openStore } from ${JSON.stringify(pathToFileURL(path.resolve('server/store.js')).href)};
    const store = openStore(process.argv[1]);
    for (let i = 0; ; i++) { store.write('strings', [{ i, big: 'x'.repeat(${size}) }]); if (i === 1) console.log('writing'); }`;
  for (let k = 0; k < 5; k++) {
    const child = spawn(process.execPath, ['--input-type=module', '-e', program, folder]);
    await new Promise(r => child.stdout.once('data', r));
    await new Promise(r => setTimeout(r, 7 * k));
    child.kill('SIGKILL');
    await new Promise(r => child.once('exit', r));
    const text = fs.readFileSync(path.join(folder, 'strings.json'), 'utf8');
    assert.equal(JSON.parse(text)[0].big.length, size);
    assert.equal(openStore(folder).read('strings')[0].big.length, size);
  }
});

test('takes over the files of the old program once, and leaves them', () => {
  const from = fresh(), folder = fresh(), store = openStore(folder);
  fs.mkdirSync(path.join(from, 'web'), { recursive: true });
  const put = (file, text) => fs.writeFileSync(path.join(from, file), text);
  put('lamps.json', '{"lamps": [{"ip": "192.0.2.7", "id": "0a:01"}, {"ip": "192.0.2.8", "id": "0a:02"}]}');
  put('favourites.json', '{"favourites": ["candles", "aurora"], "rotate": true}');
  put('presets.json', '{"candles": {"count": 9}}');
  const points = Array.from({ length: 400 }, (_, i) => [i, 0, i]);
  put(path.join('web', 'ledmap.js'), `/* measured */\nexport default ${JSON.stringify({ measured: 'x', points })};\n`);
  takeOver(store, from);
  assert.deepEqual(store.read('strings')[1], { name: '', driver: 'govee', address: '192.0.2.8', id: '0a:02', leds: 200 });
  assert.deepEqual(store.read('favourites'), { groups: [{ id: 'favourites', shows: ['candles', 'aurora'] }], rotate: true });
  assert.deepEqual(store.read('profiles'), [{ id: 'p-candles', name: 'candles', effect: 'candles', params: { count: 9 } }]);
  assert.deepEqual(store.read('layout').strings.map(s => s.points.length), [200, 200]);
  assert.equal(store.read('layout').strings[1].points[0][0], 200);
  assert.equal(fs.readdirSync(from).length, 4);
  store.write('strings', []);
  takeOver(store, from);
  assert.deepEqual(store.read('strings'), [], 'only once');
  // Nothing there, a damaged file, and a map before the first scan: no harm.
  const other = openStore(fresh());
  takeOver(other, fresh());
  put('lamps.json', '{'); put(path.join('web', 'ledmap.js'), 'export default null;\n');
  takeOver(other, from);
  assert.ok(!other.has('strings') && !other.has('layout') && other.has('favourites'));
});

test('the show survives a restart, and goes on where it was', () => {
  const store = openStore(fresh());
  assert.equal(openShow(store, known).get().id, 'blades', 'a tree that was never told plays something');
  store.write('show', { id: 'aurora', params: { speed: 2 }, since: new Date(Date.now() - 60000).toISOString() });
  const show = openShow(store, known), { id, params, start } = show.forPlayers();
  assert.deepEqual([id, params], ['aurora', { speed: 2 }]);
  assert.ok(Math.abs(now() - start - 60) < 1);
  assert.equal(openShow(store, id => id !== 'aurora' && known(id)).get().id, 'blades', 'an effect that is gone');
  store.write('show', { id: 'aurora', params: { mint_s: 6 }, since: new Date().toISOString(), last: { id: 'planes', params: { colors_1: [1, 2, 3] } } });
  const later = openShow(store, find);
  assert.deepEqual([later.get().params, later.last().params], [{ low_s: 6 }, { colour_1: [1, 2, 3] }], 'settings that were renamed since');
});

test('tuning keeps the start, and is saved a moment later', () => {
  const store = openStore(fresh()), show = openShow(store, known);
  show.set('aurora');
  const { start } = show.forPlayers(), { since } = show.get();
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
  const store = openStore(fresh()), show = openShow(store, known);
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
  log('at tree.home and 192.0.2.7, device AA:BB:CC:DD:EE:FF, string 0A:02 in', path.join(os.homedir(), 'tree'), pathToFileURL(path.join(os.homedir(), 'tree')).href);
  log(`Error: at draw (${pathToFileURL(file).href}:3:5) at ${file}`);
  const text = recentLog();
  assert.match(text, /draw \(\.\/tests\/x\.js:3:5\)/, 'the program\'s own files are still named');
  assert.ok(!text.includes(pathToFileURL(os.homedir()).href));
  for (const secret of ['tree.home', '192.0.2', 'AA:BB', '0A:02', os.homedir()]) assert.ok(!text.includes(secret), secret);
  hide([]);
});
