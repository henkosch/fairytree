/* The file with all settings: what may be in it, and that restoring it is one step that
 * is done or not done, wherever the program ends. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { after } from 'node:test';
import { isDeepStrictEqual } from 'node:util';
import { openPlayer } from '../player/index.js';
import { openReloadableHome } from '../server/trees/reloadable-home.js';
import { changesFor, settingsNow } from '../server/backup/settings-backup.js';
import { FORMAT, checkSettings } from '../server/backup/settings-check.js';
import { openSettingsFile } from '../server/backup/settings-restore.js';
import { NotSaved, openStore } from '../server/storage/store.js';
import { isHomeAddress } from '../shared/node/home-addresses.js';
import { LARGEST_FILE, fileNameOf, fileTextOf } from '../shared/settings-file.js';
import { endAt } from './help/end-at.js';

const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), 'tree-backup-'));
after(() => fs.rmSync(ROOT, { recursive: true, force: true }));
let count = 0;
const fresh = () => path.join(ROOT, String(++count));
const player = openPlayer({ onEvent() {} });
/** A home that nobody plays, and what the page can ask about its settings. */
function openHomeIn(folder, t) {
  const store = openStore(folder), home = openReloadableHome(store, { version: '1.0.0', plays: false, player });
  t.after(() => home.close());
  const link = { readAgain: async () => {} };
  return { store, home, file: openSettingsFile({ home, player, store, version: '1.0.0', plays: true, link }) };
}

const points = (length, wide = 1) => Array.from({ length }, (_, i) => [wide * Math.cos(i), wide * Math.sin(i), i / 3]);
const govee = n => ({ name: `String ${n}`, driver: 'govee', address: `169.254.2.${n}`, id: `XX:0${n}`, leds: 30 });
const SLOT = { id: 's-1', days: [1, 7], start: '17:00', play: { group: 'g-1' }, every_min: 5, brightness: 60 };
/** A file with something in every part of it. */
const example = () => ({
  program: 'magic-fairy-tree',
  format: 1,
  version: '1.0.0',
  saved: '2026-12-23T17:00:00.000Z',
  home: { flashing: false, fps: 20, home_assistant_language: 'hu' },
  trees: [
    {
      id: '1',
      brightness: 60,
      receive: { on: true, port: 4048 },
      microphone: { sensitivity: 0.5, device: null },
      turns: { on: true, group: 'g-1' },
      timetable: { on: true, slots: [SLOT] },
      look: { fir: 'spruce', table: false },
      strings: [govee(1), govee(2)],
      layout: { strings: [{ points: points(30) }, { points: points(30, 2), guessed: true }], wound: { turns: 7.5, from: 'top' } },
      layout_before: null,
    },
    { id: '3', name: 'Balcony', strings: [govee(3)] },
  ],
  groups: [
    { id: 'favourites', name: '', shows: ['candles', 'gone_long_ago'] },
    { id: 'g-1', name: 'Evening', shows: ['p-1', 'r-1', 'own-snow'] },
  ],
  profiles: [
    { id: 'p-1', name: 'Blue', effect: 'candles', params: { count: 9 } },
    { id: 'p-2', name: 'Slow', effect: 'own-snow', params: { pace: 1, sky: [0, 0, 90] } },
  ],
  recipes: [{ id: 'r-1', name: 'Lake', mood: 'calm', layers: [{ block: 'rings', size: 1.5 }] }],
  effects: { 'snow.js': 'export default 1;\r\n', '_shared.js': '// é\n' },
});
const check = file => checkSettings(file, player);
const OFF = () => true;
const LIT = () => false;
/** A data folder with these settings. */
async function folderWith(file, folder = fresh()) {
  const store = openStore(folder);
  store.writeAll(changesFor(await check(file), store, LIT));
  return folder;
}
const lasting = ({ saved, ...settings }) => settings;
const inFolder = folder => lasting(settingsNow(openStore(folder), '1.0.0'));

test('what was saved is what comes back, to the last letter', async () => {
  const folder = await folderWith(example());
  assert.deepEqual(inFolder(folder), lasting(example()));
  assert.equal(fs.readFileSync(path.join(folder, 'effects', 'snow.js'), 'utf8'), 'export default 1;\r\n');
  assert.deepEqual(await check(JSON.parse(fileTextOf(example()))), example());
});

test('a home where nothing was set up is a file, too, and going back to it leaves nothing behind', async () => {
  const empty = settingsNow(openStore(fresh()), '1.0.0');
  assert.deepEqual(empty.trees, [{ id: '1' }]);
  const folder = await folderWith(example());
  await folderWith(empty, folder);
  assert.deepEqual(inFolder(folder), { ...lasting(empty), home: { home_assistant_language: 'hu' }, trees: [{ id: '1' }] });
  // Only what somebody wrote themselves is put away, and not deleted.
  assert.ok(fs.existsSync(path.join(folder, 'effects', 'snow.js.bak')));
});

test('the file can be read by people, and its name says of which day it is', () => {
  const text = fileTextOf(example());
  assert.match(text, /\n +\[1, 0, 0\],\n/, 'a point is one line');
  assert.match(text, /"days": \[1, 7\]/);
  assert.match(fileTextOf({ text: '[\n 1,\n 2\n]' }), /"\[\\n 1,\\n 2\\n\]"/, 'nothing is done to a text');
  assert.equal(fileNameOf(new Date(2026, 0, 5)), 'magic-fairy-tree-2026-01-05.json');
});

test('the largest home there can be fits into the file', () => {
  // As the scan and the setup write them, with three places.
  const string = { points: points(500, 3.7).map(point => point.map(value => Number(value.toFixed(3)))) };
  const layout = { strings: Array.from({ length: 10 }, () => string) };
  const trees = Array.from({ length: 10 }, () => ({ layout, layout_before: layout }));
  assert.ok(fileTextOf({ trees }).length < 0.7 * LARGEST_FILE);
});

test('a part that no request could bring refuses the whole file, and is named', async () => {
  const tree = change => file => change(file.trees[0]);
  const wrong = {
    home: [f => (f.home.fps = 29), f => (f.home.flashing = 'no'), f => (f.home.password = 'x'), f => (f.home = [])],
    file: [f => (f.password = {}), f => (f.saved = 'yesterday'), f => delete f.saved],
    trees: [
      f => (f.trees = {}),
      f => f.trees.shift(),
      f => (f.trees[1].id = '1'),
      f => (f.trees[1].id = '../../x'),
      f => (f.trees[1].id = 3),
      f => (f.trees[1].name = { toString: 1 }),
      f => (f.trees[1].mqtt = {}),
      f => (f.trees = Array.from({ length: 11 }, (_, i) => ({ id: String(i + 1) }))),
    ],
    brightness: [tree(t => (t.brightness = 0)), tree(t => (t.brightness = '60'))],
    receive: [tree(t => (t.receive.port = 80)), tree(t => (t.receive = { on: 1 }))],
    music: [tree(t => (t.microphone.device = 'candles')), tree(t => (t.microphone.sensitivity = 2))],
    timetable: [
      tree(t => (t.timetable.slots[0].start = '25:00')),
      tree(t => (t.timetable.slots = Array(101).fill(SLOT))),
      tree(t => delete t.timetable.on),
    ],
    look: [tree(t => (t.look = { fir: 'palm' }))],
    strings: [
      tree(t => (t.strings[0].driver = '../../evil')),
      tree(t => (t.strings[0].address = 'http://169.254.2.1/')),
      tree(t => (t.strings[0].leds = 1e9)),
      tree(t => (t.strings[1] = govee(1))),
      tree(t => (t.strings = Array.from({ length: 51 }, (_, i) => govee(i + 1)))),
      tree(t => (t.strings = [1, 2, 3].map(n => ({ ...govee(n), leds: 2000 })))),
      f => (f.trees[1].strings = [govee(2)]),
    ],
    layout: [
      tree(t => (t.layout.strings[0].points[3] = [1, 2])),
      tree(t => (t.layout.strings[0].points[3] = [1, 2, null])),
      tree(t => (t.layout.strings[0].points[3] = [1, 2, 1e300])),
      tree(t => (t.layout.strings[0].points = points(2001))),
      tree(t => (t.layout.strings = Array.from({ length: 20 }, () => ({ points: points(1000) })))),
      tree(t => (t.layout.strings = [])),
      tree(t => (t.layout.wound.turns = 1e9)),
      tree(t => (t.layout_before = {})),
    ],
    groups: [
      f => (f.groups[1].id = 'favourites'),
      f => (f.groups[0].shows = 'candles'),
      f => (f.groups[0].shows = ['x'.repeat(101)]),
      f => (f.groups[1].id = {}),
      f => (f.groups = Array.from({ length: 201 }, (_, i) => ({ id: `g-${i}`, name: 'x', shows: [] }))),
      tree(t => (t.turns.group = 5)),
    ],
    profiles: [
      f => (f.profiles[0].id = '../../p-1'),
      f => (f.profiles[0].id = 'candles'),
      f => (f.profiles[1].id = 'p-1'),
      f => (f.profiles[0].name = ''),
      f => (f.profiles[0].flashes = false),
      f => (f.profiles[1].params.pace = 'fast'),
      f => (f.profiles[1].params['a b'] = 1),
    ],
    recipes: [
      f => (f.recipes[0].layers[0].block = 'bomb'),
      f => (f.recipes[0].id = 'lake'),
      f => (f.recipes[0].flashes = false),
      f => f.recipes.push(f.recipes[0]),
    ],
    effects: [
      ...['../x.js', 'a/b.js', 'a\\b.js', 'C:x.js', 'snow.mjs', 'Snow.js', 'x.js.next', 'con.js', '.js', '', `${'x'.repeat(50)}.js`].map(
        name => f => (f.effects[name] = ''),
      ),
      f => (f.effects['_SHARED.js'] = ''),
      f => (f.effects['snow.js'] = 'é'.repeat(100001)),
      f => (f.effects['snow.js'] = ['x']),
      f => (f.effects = ['x']),
    ],
  };
  for (const [part, changes] of Object.entries(wrong)) {
    for (const change of changes) {
      const file = structuredClone(example());
      change(file);
      const isNamed = ({ status, message, more }) => {
        assert.deepEqual([status, message, more.part], [400, 'part', part], change.toString());
        return typeof more.reason === 'string';
      };
      await assert.rejects(check(file), isNamed, change.toString());
    }
  }
});

test('a wrong part of one tree names the tree', async () => {
  const file = example();
  file.trees[1].brightness = 1;
  await assert.rejects(check(file), ({ more }) => more.tree === '3' && more.name === 'Balcony');
});

test('another file is not taken for one of ours, and a newer format is refused with its version', async () => {
  for (const other of [{}, { format: 1 }, { ...example(), program: 'x' }, { ...example(), format: '1' }, { ...example(), format: 0 }])
    await assert.rejects(check(other), { status: 400, message: 'not ours' });
  const newer = { ...example(), format: FORMAT + 1, version: '3.0.0', lamps: [] };
  await assert.rejects(check(newer), ({ message, more }) => message === 'newer' && more.version === '3.0.0');
});

test('an older file, with less in it and settings by their former names, is understood', async () => {
  const { program, format, saved } = example();
  const profiles = [{ id: 'p-1', name: 'Aurora', effect: 'aurora', params: { mint: [1, 2, 3], unheard_of: 5 } }];
  const settings = await check({ program, format, saved, trees: [{ id: '1' }], profiles });
  assert.deepEqual(settings.profiles[0].params, { low: [1, 2, 3] });
  assert.deepEqual([settings.home, settings.effects, settings.groups], [{}, {}, undefined]);
});

/** Every place in a file: calls `change(holder, key)` for each in turn, on a new copy. */
function everywhere(file, change) {
  const ways = [];
  const walk = (value, way) => {
    if (way.length) ways.push(way);
    // All points are alike.
    if (value && typeof value === 'object') for (const key of Object.keys(value).slice(0, 12)) walk(value[key], [...way, key]);
  };
  walk(file, []);
  return ways.map(way => {
    const copy = structuredClone(file);
    change(way.slice(0, -1).reduce((inside, key) => inside[key], copy), way.at(-1));
    return { copy, where: way.join('.') };
  });
}

test('whatever stands anywhere in a file, it is taken or refused, and never an error of the program', async () => {
  const odd = [{ toString: 1 }, { valueOf: 1, toString: null }, null, [], [null], {}, '', -1, 1e308, true, [[[]]]];
  for (const value of odd) {
    for (const { copy, where } of everywhere(example(), (holder, key) => (holder[key] = value))) {
      await check(copy).catch(e => assert.ok(e.status === 400, `${where} = ${JSON.stringify(value)}: ${e.stack}`));
    }
  }
});

test('lights are at addresses of a home network only, and the refusal names the string', async () => {
  const fine = ['10.0.0.0', '172.16.0.0', '172.30.32.2', '192.168.0.0', '169.254.1.2', 'fe80::1', 'fd12::1'];
  fine.push('tree', 'wled-tree.local', 'tree.lan', 'tree.home.arpa', 'tree.internal', '::ffff:172.16.0.0');
  for (const address of fine) assert.ok(isHomeAddress(address), address);
  const wrong = ['8.8.8.8', '192.0.2.1', '172.32.0.1', '100.64.0.1', '0.0.0.0', '255.255.255.255', '239.255.0.1'];
  wrong.push('2001:db8::1', '::ffff:8.8.8.8', '::', '127.0.0.1', '127.1.2.3', '::1', '::ffff:127.0.0.1', 'localhost', 'a.localhost');
  // Other ways to write 8.8.8.8, and 127.0.0.1.
  wrong.push('134744072', '0x08080808', '010.8.8.8', '8.526344', '0x7f.1', '2130706433', 'example.com', 'tree.local.example.com');
  wrong.push('tree.local.', '', ' ', 'a b', null, 5, { toString: 1 });
  for (const address of wrong) assert.ok(!isHomeAddress(address), String(JSON.stringify(address)));
  const file = example();
  file.trees[0].strings[1].address = '8.8.8.8';
  await assert.rejects(check(file), ({ more }) => {
    assert.deepEqual([more.part, more.tree], ['strings', '1']);
    return /^string 2 \(String 2\): the address/.test(more.reason);
  });
});

test('a home that was opened anew cannot be written over by the one before, and its checks end', async t => {
  const folder = fresh();
  const store = openStore(folder);
  const home = openReloadableHome(store, { version: '1', plays: false, player });
  t.after(() => home.close());
  const tree = home.treeOf('1');
  tree.setBrightness(50);
  tree.setBrightness(45);
  const checking = tree.check('candles', { count: 9 }, { seconds: 100000, rest_ms: 5 });
  const isEnded = assert.rejects(checking, { status: 409, message: 'changed meanwhile' });
  await home.reopen(
    () => {
      assert.equal(store.read('settings').brightness, 45, 'what was dragged is kept before');
      store.writeAll([store.asChange('settings', { brightness: 70 }), store.asChange('look', { fir: 'slim' })]);
    },
    () => assert.fail('it can be opened'),
  );
  assert.throws(() => tree.setBrightness(20), NotSaved);
  assert.throws(() => tree.setLook({ fir: 'none' }), NotSaved);
  assert.throws(() => tree.setTimetable({ on: false }), NotSaved);
  await isEnded;
  await assert.rejects(tree.check('sea', {}, { seconds: 1, rest_ms: 0 }), { status: 409 });
  assert.deepEqual([store.read('settings'), store.read('look')], [{ brightness: 70 }, { fir: 'slim' }]);
  assert.notEqual(home.treeOf('1'), tree);
  home.treeOf('1').setBrightness(80);
  assert.equal(store.read('settings').brightness, 80);
});

test('a tree of the home before tells the player nothing any more, for another one has its place', async t => {
  const store = openStore(fresh()), told = [];
  const listening = Object.fromEntries(Object.entries(player).map(([name, act]) => [name, (...given) => {
    told.push(name);
    return act(...given);
  }]));
  const home = openReloadableHome(store, { version: '1', plays: true, player: listening });
  t.after(() => home.close());
  await home.play();
  const former = { ...home }, tree = home.treeOf('1'), second = home.add('Porch');
  await home.play();
  const removing = former.remove(second);
  await home.reopen(() => {}, () => assert.fail('it can be opened'));
  told.length = 0;
  await removing;
  tree.switchLights(false);
  tree.chooseShow().put('candles', {});
  tree.next();
  tree.followFps();
  assert.throws(() => tree.setBrightness(20), NotSaved);
  assert.deepEqual(told.filter(name => /^(set|show|end)/.test(name)), []);
  assert.notEqual(home.treeOf('1').shown().id, null);
});

test('what could not be saved before is no danger to the files that were restored', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  t.mock.method(console, 'log', () => {});
  const folder = fresh();
  fs.mkdirSync(folder);
  const store = openStore(folder);
  const home = openReloadableHome(store, { version: '1', plays: false, player });
  t.after(() => home.close());
  const inTheWay = ['settings.json.bak.tmp', 'show.json.tmp'].map(name => path.join(folder, name));
  for (const one of inTheWay) fs.mkdirSync(one);
  const tree = home.treeOf('1');
  assert.throws(() => tree.setBrightness(20), NotSaved);
  tree.switchLights(false);
  const { show, ...others } = tree.notSaved();
  assert.deepEqual([show.id, others], [null, { brightness: 20 }]);
  for (const one of inTheWay) fs.rmdirSync(one);
  await home.reopen(
    () => {
      assert.deepEqual(tree.notSaved(), {}, 'now it can be, so it is first');
      const files = { settings: { brightness: 70 }, show: { id: 'aurora', params: {}, since: new Date().toISOString() } };
      store.writeAll(Object.entries(files).map(([name, value]) => store.asChange(name, value)));
    },
    () => assert.fail('it can be opened'),
  );
  tree.switchLights(true);
  t.mock.timers.tick(10 * 60e3);
  assert.deepEqual([store.read('settings').brightness, store.read('show').id], [70, 'aurora']);
  assert.deepEqual(home.treeOf('1').notSaved(), {});
});

test('names that mean something to JavaScript change nothing about it', async () => {
  const evil = '{"on":true,"polluted":true}';
  const text = JSON.stringify(example());
  const places = [
    text.replace('{', `{"__proto__":${evil},`),
    text.replace('"home":{', `"home":{"__proto__":${evil},`),
    text.replace('"wound":{', `"wound":{"__proto__":${evil},`),
    text.replace('"params":{"pace"', `"params":{"__proto__":${evil},"pace"`),
    text.replace('"effects":{', '"effects":{"__proto__":"x",'),
    text.replace('"effects":{', '"effects":{"constructor":"x",'),
  ];
  for (const place of places) await assert.rejects(check(JSON.parse(place)), { message: 'part' });
  // Where unknown settings are left out, as in a request, this one is, too.
  for (const [before, key] of [
    ['"params":{', 'params'],
    ['"look":{', 'look'],
    ['"strings":[{', 'strings'],
  ]) {
    const settings = await check(JSON.parse(text.replace(before, `${before}"__proto__":${evil},`)));
    assert.ok(!JSON.stringify(settings).includes('polluted'), key);
  }
  assert.equal({}.polluted, undefined);
});

test('what an effect does is never looked at while the file is checked', async () => {
  const file = example();
  file.effects['snow.js'] = 'globalThis.wasRun = true; while (true) {}';
  await check(file);
  assert.equal(globalThis.wasRun, undefined);
});

test('the password, the names of the page and the connection to Home Assistant are not in it, and stay', async () => {
  const folder = await folderWith(example());
  const store = openStore(folder);
  const own = { password: { hash: 'secret' }, names: ['tree.example'] };
  const broker = { on: true, address: '169.254.2.9', name: 'tree', password: 'secret', home: '0123abcd', told: ['1'] };
  store.write('settings', { ...store.read('settings'), ...own });
  store.write('mqtt', { ...broker, language: 'de' });
  fs.mkdirSync(path.join(folder, 'drivers'));
  fs.writeFileSync(path.join(folder, 'drivers', 'mine.js'), 'secret');
  assert.ok(!/secret|tree\.example|169\.254\.2\.9/.test(JSON.stringify(settingsNow(store, '1'))));
  store.writeAll(changesFor(await check({ ...example(), home: {} }), store, LIT));
  const { receive, microphone, brightness } = example().trees[0];
  assert.deepEqual(store.read('settings'), { ...own, receive, microphone, brightness });
  assert.deepEqual(store.read('mqtt'), { ...broker, language: 'de' }, 'no language in the file: that of here stays');
  store.writeAll(changesFor(await check(example()), store, LIT));
  assert.deepEqual(store.read('mqtt'), { ...broker, language: 'hu' });
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(folder, 'settings.json.bak'))), store.read('settings'));
  assert.ok(fs.existsSync(path.join(folder, 'drivers', 'mine.js')));
});

test('what a trial showed is only kept for the very same text', async () => {
  const folder = await folderWith(example());
  const store = openStore(folder);
  const { effects } = example();
  const good = files => ({ good: { id: 'x', file: 'x', version: '1', files }, about: {} });
  store.write('own_effects', { 'snow.js': good(effects), 'rain.js': good({ 'rain.js': 'gone' }) });
  store.writeAll(changesFor(await check({ ...example(), effects: { ...effects, 'new.js': 'x' } }), store, LIT));
  assert.deepEqual(Object.keys(store.read('own_effects')), ['snow.js']);
  store.writeAll(changesFor(await check({ ...example(), effects: { ...effects, '_shared.js': 'other' } }), store, LIT));
  assert.deepEqual(store.read('own_effects'), {});
});

test('a tree that is dark is dark afterwards, and its timetable waits for the next slot', async () => {
  const folder = fresh();
  const store = openStore(folder);
  store.write('show', { id: 'aurora', params: { fold_s: 3 }, since: '2026-12-22T17:00:00.000Z', last: null });
  store.writeAll(changesFor(await check(example()), store, OFF));
  const shown = store.read('show');
  assert.deepEqual([shown.id, shown.last], [null, { id: 'aurora', params: { fold_s: 3 } }]);
  const { begun, hand } = store.read('timetable');
  assert.deepEqual([begun.slot, hand], [SLOT, 'show']);
  assert.equal(store.inside('trees/3').read('show').id, null);
  store.writeAll(changesFor(await check(example()), store, LIT));
  assert.equal(store.read('timetable').begun, undefined);
});

test('lights of a dark tree stay off on another tree, also if only a part of their controller goes there', async t => {
  const dmx = (universe, leds) => ({ name: 'Porch', driver: 'e131', address: '169.254.2.7', universe, leds });
  // It takes universes 1 and 2, and the one in the file only the second of them.
  for (const [wanted, isDark] of [[dmx(2, 170), true], [dmx(3, 170), false]]) {
    const { store, home, file } = openHomeIn(fresh(), t);
    const settings = strings => ({ ...example(), trees: [{ id: '1' }, { id: '2', strings }] });
    await file.restore(settings([dmx(1, 340)]));
    home.treeOf('2').switchLights(false);
    home.treeOf('1').switchLights(true);
    await file.restore({ ...settings([]), trees: [{ id: '1', strings: [wanted] }, { id: '2' }] });
    assert.deepEqual(home.trees().map(tree => tree.shown().id === null), [isDark, true], `universe ${wanted.universe}`);
    assert.equal(store.read('strings').length, 1);
  }
});

test('"never flash" that could not be saved is in the file all the same, and holds when that is restored', async t => {
  const folder = fresh(), { store, home, file } = openHomeIn(folder, t);
  const inTheWay = path.join(folder, 'settings.json.tmp');
  await home.allowFlashing(true);
  fs.mkdirSync(inTheWay);
  await assert.rejects(home.allowFlashing(false), NotSaved);
  fs.rmdirSync(inTheWay);
  assert.deepEqual([home.mayFlash(), store.read('settings').flashing], [false, true]);
  const saved = await file.save();
  assert.equal(saved.home.flashing, false);
  await file.restore(saved);
  assert.deepEqual([home.mayFlash(), store.read('settings').flashing], [false, false]);
  // Another file allows it, and going back forbids it again.
  await home.allowFlashing(true);
  fs.mkdirSync(inTheWay);
  await assert.rejects(home.allowFlashing(false), NotSaved);
  fs.rmdirSync(inTheWay);
  await file.restore({ ...saved, home: { flashing: true } });
  assert.equal(home.mayFlash(), true);
  assert.equal(store.read('before_restore').home.flashing, false);
});

test('undoing takes only what somebody was shown: if other settings were restored meanwhile, nothing happens', async t => {
  const { home, file } = openHomeIn(fresh(), t);
  const bright = percent => ({ ...example(), trees: [{ id: '1', brightness: percent }] });
  const now = () => home.treeOf('1').state().brightness;
  await assert.rejects(file.undo({ saved: '2026-12-23T17:00:00.000Z' }), { status: 409, message: 'nothing to undo' });
  await file.restore(bright(20));
  const shown = await file.before();
  await file.restore(bright(30));
  await assert.rejects(file.undo(shown), { status: 409, message: 'changed meanwhile' });
  assert.equal(now(), 30);
  await file.undo(await file.before());
  assert.equal(now(), 20);
});

test('own effects that still wait for their place are in the file as they are decided', async t => {
  t.mock.method(Atomics, 'wait', () => 'timed-out');       // nobody lets go of it meanwhile
  const { store, file } = openHomeIn(await folderWith(example()), t);
  const wanted = { ...example(), effects: { 'snow.js': 'export default 2;' } };
  const { renameSync } = fs;
  // Another program reads all of them: Windows lets nothing take their place then.
  const held = t.mock.method(fs, 'renameSync', (from, to) => {
    if (/effects.*\.js$/.test(to)) throw Object.assign(new Error('busy'), { code: 'EBUSY' });
    renameSync(from, to);
  });
  await file.restore(wanted);
  assert.ok(fs.existsSync(store.pathOf('effects/snow.js.next')), 'it is really held');
  assert.deepEqual((await file.save()).effects, wanted.effects);
  held.mock.restore();
  assert.deepEqual((await file.save()).effects, wanted.effects);
});

const namesIn = store => fs.readdirSync(store.pathOf('effects')).filter(name => name.endsWith('.js')).sort();
test('a file whose name differs only in capitals gives way, whatever the folder thinks of capitals', async t => {
  const { store, file } = openHomeIn(await folderWith(example()), t);
  const wanted = { ...example(), effects: { 'snow.js': 'x', '_Shared.js': 'y' } };
  await file.restore(wanted);
  assert.deepEqual(namesIn(store), ['_Shared.js', 'snow.js']);
  assert.deepEqual((await file.save()).effects, wanted.effects);
  await file.undo(await file.before());
  assert.deepEqual(namesIn(store), ['_shared.js', 'snow.js']);
});

test('where names with other capitals are other files, as on Linux, the one before goes', async t => {
  const folder = await folderWith(example()), store = openStore(folder), wanted = await check(example());
  wanted.effects = { 'snow.js': wanted.effects['snow.js'], '_Shared.js': 'y' };
  const changed = () => changesFor(wanted, store, LIT).flatMap(({ files }) => files)
    .filter(({ file }) => file.endsWith('.js')).map(({ file, isGone = false }) => [path.basename(file), isGone]);
  const there = isThere => t.mock.method(fs, 'existsSync', file => (
    path.basename(path.dirname(file)) === 'effects' ? isThere(path.basename(file)) : !!fs.statSync(file, { throwIfNoEntry: false })
  ));
  const linux = there(name => ['snow.js', '_shared.js'].includes(name));
  assert.deepEqual(changed(), [['_shared.js', true], ['_Shared.js', false]]);
  linux.mock.restore();
  there(name => ['snow.js', '_shared.js'].includes(name.toLowerCase()));
  assert.deepEqual(changed(), [['_Shared.js', false]], 'on Windows it is the same file');
});

test('the order in which a system tells the names of files changes nothing', async t => {
  const store = openStore(await folderWith(example())), { readdirSync } = fs;
  const told = () => Object.keys(settingsNow(store, '1.0.0').effects);
  assert.deepEqual(told(), ['_shared.js', 'snow.js']);
  t.mock.method(fs, 'readdirSync', (...given) => readdirSync(...given).reverse());
  assert.deepEqual(told(), ['_shared.js', 'snow.js']);
});

test('ended at any of its file operations, a restore is done as a whole or not at all, and the way back with it', async t => {
  t.mock.method(fs, 'fsyncSync', () => {});
  const other = example();
  Object.assign(other, { profiles: [], effects: { 'rain.js': 'x', '_shared.js': 'y' }, home: { fps: 10 } });
  delete other.trees[0].layout_before;
  delete other.trees[0].look;
  other.trees[1] = { id: '2', brightness: 10, strings: [govee(2)] };
  other.trees[0].strings.pop();
  const from = await folderWith(other);
  const wanted = await check(example());
  const seen = [];
  for (let number = 1; ; number++) {
    const folder = fresh();
    fs.cpSync(from, folder, { recursive: true });
    const isEnded = endAt(number, () => {
      const store = openStore(folder);
      store.writeAll([store.asChange('before_restore', settingsNow(store, '1.0.0')), ...changesFor(wanted, store, LIT)]);
    });
    openStore(folder);                   // the next start does what is left
    const found = inFolder(folder);
    const isDone = isDeepStrictEqual(found, lasting(wanted));
    if (!isDone) assert.deepEqual(found, inFolder(from), `ended at ${number}`);
    const back = openStore(folder).read('before_restore');
    assert.deepEqual(back && lasting(back), isDone ? inFolder(from) : null);
    assert.ok(!fs.existsSync(path.join(folder, 'together.json')));
    seen.push(isDone);
    if (!isEnded) break;
  }
  assert.ok(seen.length > 50 && !seen[0] && seen.at(-1));
  assert.equal(seen.lastIndexOf(false) + 1, seen.indexOf(true), 'one moment decides');
});

test('a restore into an empty folder that fails leaves nothing that a restart would find', async t => {
  const folder = fresh();
  fs.mkdirSync(folder);
  const { home, file } = openHomeIn(folder, t);
  const before = [home.treeOf('1').state().brightness, home.mayFlash()];
  // Everything can be written but the list that decides.
  fs.mkdirSync(path.join(folder, 'together.json.tmp'));
  await assert.rejects(file.restore({ ...example(), home: { flashing: false } }), NotSaved);
  const { home: restarted } = openHomeIn(folder, t);
  assert.deepEqual([restarted.treeOf('1').state().brightness, restarted.mayFlash()], before);
});

test('if no home can be opened with the new files, everything goes on with those before', async () => {
  const done = [];
  let isBroken = false;
  const open = () => {
    if (isBroken) throw new Error('no home');
    const number = done.filter(what => what === 'open').length;
    done.push('open');
    return {
      number,
      saveNow: () => done.push('saved'),
      letGo: () => done.push('let go'),
      play: async () => done.push('play'),
      // The first tree is there in any case, the other one with the first files only.
      trees: () => [{ id: '1' }, { id: '2' }],
      treeOf: id => (id === '1' || number === 0 ? { id } : undefined),
    };
  };
  const home = openReloadableHome(null, { plays: true, player: { closeTree: id => done.push(`tree ${id} closed`) } }, open);
  const breakIt = () => {
    isBroken = true;
  };
  const mend = () => {
    isBroken = false;
    done.push('taken back');
  };
  await assert.rejects(home.reopen(breakIt, mend), /no home/);
  assert.deepEqual(done, ['open', 'saved', 'let go', 'taken back', 'open', 'tree 2 closed', 'play']);
  assert.equal(home.number, 1);
  const full = () => {
    throw new Error('disk full');
  };
  done.length = 0;
  await assert.rejects(home.reopen(full, () => assert.fail('nothing was written')), /disk full/);
  assert.deepEqual([done, home.number], [['saved'], 1], 'it goes on as if nothing had been');
});
