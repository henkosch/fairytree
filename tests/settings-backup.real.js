/* Saving all settings as a file and restoring them, on the whole program with made-up
 * strings: what is in the file, that all of it comes back, that the players never stop,
 * and that lights that are off stay off. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import test, { after, before } from 'node:test';
import { flowing, made } from './help/made-up-tree.js';
import { DATA, kept, start, stop } from './help/run-server.js';
import { eventually, pause } from './help/wait.js';

const lamps = [made(1), made(2), made(3)];
const [one, two, three] = lamps;
const entry = (lamp, name) => ({ name, driver: 'govee', address: lamp.address, id: lamp.id, leds: 200 });
const WOUND = { from: 'bottom', turns: 6, clockwise: true, stacked: false };
const effect = colour => `import { paintBy } from 'magic-fairy-tree';
import { bright } from './_shared.js';
export default { title: 'Snow', defaults: { pace: 2 }, colors: (t, s) => paintBy(s, () => bright(${colour})) };
`;
const SHARED = 'export const bright = colour => colour;\n';
const LAYERS = [{ block: 'rings', colors: ['#28a0ff'], size: 1.5 }];
/** All day long, with a new slot every hour: one of them has always just begun. */
const slotsOf = play =>
  Array.from({ length: 24 }, (_, hour) => ({
    id: `s-${hour}`,
    days: [1, 2, 3, 4, 5, 6, 7],
    start: `${String(hour).padStart(2, '0')}:00`,
    play,
    every_min: 3,
    brightness: 70,
  }));

let home;
const get = (what, tree) => home.get(what, tree);
async function post(what, body, tree) {
  const answer = await home.post(what, body, tree);
  assert.equal(answer.status, 200, `${what}: ${JSON.stringify(answer)}`);
  return answer;
}
/** Back to what was set before the last time. */
const undo = async () => post('settings-backup/undo', { saved: (await get('settings-backup/before')).saved });
const setUp = async (tree, strings, more = {}) =>
  post('setup', { revision: (await get('setup', tree)).revision, strings, ...more }, tree);
const ownIsReady = file =>
  eventually(
    `${file} is ready`,
    async () => (await get('state')).effects.some(own => own.file === file),
    60000,
    () => home.said().split('\n').slice(-20).join('\n'),
  );
const writeEffect = (file, text) => {
  fs.mkdirSync(path.join(DATA, 'effects'), { recursive: true });
  fs.writeFileSync(path.join(DATA, 'effects', file), text);
};
/** Without what is another one every time. */
const lasting = ({ saved, ...settings }) => settings;
/** All that is set, as the files have it. */
const filesNow = () => ({
  texts: Object.fromEntries(
    fs
      .readdirSync(path.join(DATA, 'effects'))
      .filter(file => file.endsWith('.js'))
      .map(file => [file, fs.readFileSync(path.join(DATA, 'effects', file), 'utf8')]),
  ),
  ...Object.fromEntries(
    ['strings', 'layout', 'layout_before', 'look', 'trees', 'trees/2/strings', 'trees/2/layout', 'trees/2/tree'].map(name => [
      name,
      fs.existsSync(path.join(DATA, `${name}.json`)) ? kept(name) : null,
    ]),
  ),
  slots: kept('timetable').slots,
  // Whether something flashes is measured in the background.
  made: ['profiles', 'recipes'].map(name => kept(name).map(({ flashes, ...own }) => own)),
  groups: kept('favourites').groups,
  language: kept('mqtt').language,
});
/** What only the owner writes there by hand. */
const setNames = names =>
  fs.writeFileSync(path.join(DATA, 'settings.json'), JSON.stringify({ ...kept('settings'), names }));
const lit = lamp => lamp.shows === 'ours' && lamp.light > 0;
/** For how long a string showed something of its own at most since then, in ms. */
function longestOwn({ seen }, since) {
  const spans = seen.map(({ at, what }, i) => ({ what, from: Math.max(at, since), to: seen[i + 1]?.at ?? performance.now() }));
  return Math.max(0, ...spans.filter(({ what }) => what === 'own').map(({ from, to }) => to - from));
}

before(() => Promise.all(lamps.map(lamp => lamp.power())));
after(() => Promise.all(lamps.map(lamp => lamp.power(false))));

test('everything is saved, everything is changed, everything comes back, and the way back again', { timeout: 240000 }, async () => {
  home = await start();
  writeEffect('_shared.js', SHARED);
  writeEffect('snow.js', effect('[90, 20, 0]'));
  await ownIsReady('snow.js');
  await setUp(1, [entry(one, 'Low'), entry(two, 'High')], { wound: WOUND });
  // Measured by hand: so there is a layout to go back to, too.
  const marks = [0, 30, 58, 84, 108, 130, 150, 168, 184, 198];
  await post('scan/by_hand', { strings: [marks, marks], clockwise: true });
  await post('tree', { name: 'Balcony' });
  await setUp(2, [entry(three, '')], { wound: WOUND });
  await post('look', { fir: 'spruce', baubles: false, height: 1.4 });
  const { saved: profile } = await post('profile', { name: 'Kék gyertyák', effect: 'candles', params: { count: 9 } });
  const { saved: ownProfile } = await post('profile', { name: 'Slow snow', effect: 'own-snow', params: { pace: 1 } });
  const { saved: recipe } = await post('recipe', { name: 'Lake', mood: 'calm', layers: LAYERS });
  const { saved: group } = await post('group', { name: 'Evening', shows: [profile, recipe, 'own-snow'] });
  await post('timetable', { on: false, slots: slotsOf({ group }) });
  await post('lights', { brightness: 60, fps: 20 });
  await post('lights', { brightness: 35 }, 2);
  await post('microphone', { sensitivity: 0.5 });
  await post('mqtt', { language: 'hu' });
  setNames(['tree.example']);

  const file = await get('settings-backup');
  assert.equal(file.program, 'magic-fairy-tree');
  assert.equal(file.format, 1);
  const text = JSON.stringify(file);
  assert.ok(!text.includes('tree.example'), 'which names the page has is no matter of the file');
  assert.deepEqual(Object.keys(file.effects).sort(), ['_shared.js', 'snow.js']);
  assert.equal(file.home.home_assistant_language, 'hu');
  assert.deepEqual(
    file.trees.map(tree => [tree.id, tree.name, tree.strings.length, tree.brightness]),
    [
      ['1', undefined, 2, 60],
      ['2', 'Balcony', 1, 35],
    ],
  );
  const wanted = filesNow(), settings = kept('settings');

  // Everything is another way now, and the third string hangs on the first tree.
  await setUp(1, [entry(two, 'Only'), { ...entry(three, 'Third'), move: true }], {
    wound: { ...WOUND, from: 'top' },
    anew: true,
  });
  await post('tree', { id: '2', name: 'Garage' });
  await post('tree', { name: 'Garden' });
  await post('look', { fir: 'none', height: 1 });
  await post('remove', { id: profile });
  await post('profile', { id: ownProfile, name: 'Fast snow', params: { pace: 4 } });
  await post('remove', { id: group });
  await post('timetable', { slots: [] });
  await post('lights', { brightness: 90, fps: 30, flashing: false });
  await post('mqtt', { language: 'de' });
  setNames(['other.example']);
  fs.rmSync(path.join(DATA, 'effects', 'snow.js'));
  writeEffect('_shared.js', 'export const other = 1;\n');
  writeEffect('_rain.js', SHARED);
  writeEffect('rain.js', effect('[0, 20, 90]').replace('./_shared.js', './_rain.js'));
  await ownIsReady('rain.js');
  const changed = lasting(await get('settings-backup'));

  await eventually('both play', () => [two, three].every(flowing));
  await home.playing(1);
  assert.deepEqual(await get('settings-backup/before'), null);
  const about = await post('settings-backup/check', file);
  assert.deepEqual(
    [about.trees, about.strings, about.leds, about.effects, about.profiles, about.recipes, about.groups, about.slots],
    [2, 3, 600, 1, 2, 1, 1, 24],
  );
  assert.deepEqual(lasting(await get('settings-backup')), changed, 'looking into the file changes nothing');

  const restored = performance.now();
  await post('settings-backup/restore', file);
  assert.deepEqual(filesNow(), wanted);
  assert.deepEqual(kept('settings'), { ...settings, names: ['other.example'] });
  assert.deepEqual(lasting(await get('settings-backup')), lasting(file));
  assert.ok(home.said().includes('settings restored'));
  const state = await get('state');
  assert.deepEqual(
    state.trees.map(tree => tree.name),
    ['', 'Balcony'],
  );
  await home.playing(1);
  await home.playing(2);
  await eventually('all play again', () => lamps.every(flowing));
  // The second string is on the tree before and after. It has another place in the order now, so its lights are begun
  // with once more, and get their faint colour first: that is seen for about half a second.
  const own_ms = longestOwn(two, restored);
  assert.ok(own_ms < 700, `they were given back for ${Math.round(own_ms)} ms`);
  await ownIsReady('snow.js');
  assert.ok(!fs.existsSync(path.join(DATA, 'effects', 'rain.js')));

  const back = await get('settings-backup/before');
  assert.deepEqual([back.trees, back.strings], [3, 2]);
  await undo();
  assert.deepEqual(lasting(await get('settings-backup')), changed);
  await undo();
  assert.deepEqual(filesNow(), wanted, 'and forth again');

  // Nothing of it was only in memory.
  await stop(home.server);
  home = await start();
  assert.deepEqual(lasting(await get('settings-backup')), lasting(file));
  assert.deepEqual(filesNow(), wanted);
});

test('lights that are off stay off, whatever the timetable in the file says', { timeout: 120000 }, async () => {
  const file = await get('settings-backup');
  for (const tree of file.trees) tree.timetable = { on: true, slots: slotsOf({ show: 'aurora' }) };
  // Another tree, with lights that hang on a dark one now.
  file.trees.push({ id: '4', name: 'Hall', strings: [file.trees[1].strings.pop()], timetable: file.trees[0].timetable });
  await post('lights?all', { on: false });
  await eventually('all are dark', () => lamps.every(lamp => !lit(lamp)));
  // Black pictures, and then they are switched off.
  await eventually('and switched off', () => lamps.every(lamp => lamp.shows === 'nothing'));
  for (const lamp of lamps) lamp.seen.length = 0;
  await post('settings-backup/restore', file);
  await home.playing(4);
  await pause(3000);
  assert.deepEqual(lamps.flatMap(({ seen }) => seen).filter(({ light }) => light), [], 'nobody saw any light');
  for (const id of [1, 2, 4]) assert.equal((await get('state', id)).show.id, null);
  await post('lights', { on: true }, 4);
  await eventually('somebody switches them on', () => lit(three));
  assert.ok(!lit(one));

  // The same with the lights on: then the slot of now decides.
  await post('lights?all', { on: true });
  await post('show', { id: 'candles' });
  await post('settings-backup/restore', file);
  assert.equal((await get('state')).show.id, 'aurora');
  assert.equal((await get('state')).brightness, 70);
});

test('restored during a moment: that is over, and what lay below it is there', { timeout: 120000 }, async () => {
  const file = await get('settings-backup');
  for (const tree of file.trees) tree.timetable = { on: true, slots: [] };
  await post('show', { id: 'velvet' });
  await post('moment', { id: 'candles', brightness: 100, seconds: 600 });
  await post('settings-backup/restore', file);
  const lively = await get('state');
  assert.deepEqual([lively.show.id, lively.brightness, lively.moment], ['velvet', file.trees[0].brightness, null]);
  await post('lights', { on: false });
  await eventually('switched off', () => one.shows === 'nothing');
  await post('moment', { id: 'velvet', seconds: 600 });
  await eventually('the party', () => lit(one));
  await post('settings-backup/restore', file);
  assert.deepEqual([(await get('state')).show.id, (await get('state')).moment], [null, null]);
  await eventually('switched off again', () => one.shows === 'nothing');
  await post('lights', { on: true });
  assert.equal((await get('state')).show.id, 'velvet', 'and that was on last');
});

test('a file that cannot be used changes nothing, and says why', { timeout: 120000 }, async () => {
  const file = await get('settings-backup');
  const files = filesNow();
  const refused = async (change, status, answer, sendTo = 'restore') => {
    const other = structuredClone(file);
    const body = change(other) ?? other;
    const { status: got, ...said } = await home.post(`settings-backup/${sendTo}`, body);
    assert.equal(got, status, JSON.stringify(said));
    for (const [key, value] of Object.entries(answer)) assert.deepEqual(said[key], value, JSON.stringify(said));
  };
  for (const sendTo of ['check', 'restore']) {
    await refused(() => ({}), 400, { error: 'not ours' }, sendTo);
    await refused(() => '[1', 400, {}, sendTo);
    await refused(o => ({ ...o, format: 2, version: '3.1.0' }), 400, { error: 'newer', version: '3.1.0' }, sendTo);
    await refused(o => {
      o.trees[1].strings = [{ driver: 'nobody' }];
    }, 400, { part: 'strings', tree: '2' }, sendTo);
    await refused(o => {
      o.trees[0].strings[1].address = '8.8.8.8';
    }, 400, { part: 'strings', tree: '1' }, sendTo);
    await refused(o => {
      o.effects['../../server.js'] = '';
    }, 400, { error: 'part', part: 'effects' }, sendTo);
  }
  // Nothing can be written over a folder, just as on a full disk.
  const inTheWay = path.join(DATA, 'profiles.json.next');
  fs.mkdirSync(inTheWay);
  await refused(o => {
    o.home.fps = 10;
  }, 507, { error: 'not saved' });
  fs.rmdirSync(inTheWay);
  assert.equal((await get('state')).fps, file.home.fps);
  await home.playing(1);

  const large = Buffer.alloc(50e6, 32);
  const { status } = await home
    .raw('POST', '/api/settings-backup/restore', { 'content-type': 'application/json' }, large)
    // Nobody reads all of that: the connection may be closed while it is still being sent.
    .catch(() => ({ status: 413 }));
  assert.equal(status, 413);
  assert.deepEqual(filesNow(), files);
  assert.deepEqual(lasting(await get('settings-backup')), lasting(file));
});

/** A request whose body is on its way for as long as somebody likes: { answer, finish() }. */
function halfSent(what, body, headers = { 'content-type': 'application/json' }) {
  const bytes = Buffer.from(body);
  const options = { port: home.port, method: 'POST', path: `/api/${what}`, headers: { ...headers, 'content-length': bytes.length } };
  const request = http.request(options);
  const answer = new Promise((done, failed) => {
    request.on('error', failed);
    request.on('response', response => {
      let text = '';
      response.on('data', data => {
        text += data;
      });
      response.on('end', () => done({ status: response.statusCode, ...JSON.parse(text) }));
    });
  });
  request.write(bytes.subarray(0, -1));
  return { answer, finish: () => request.end(bytes.subarray(-1)) };
}

test('what was asked while settings were restored is done with the new ones, and undoes nothing of them', { timeout: 60000 }, async () => {
  await post('lights', { brightness: 80 });
  const file = await get('settings-backup');
  file.trees[0].look = { fir: 'slim', height: 1.2 };
  const { revision, strings } = await get('setup');
  const look = halfSent('look', '{"baubles":true}');
  const setup = halfSent('setup', JSON.stringify({ revision, strings: strings.slice(1) }));
  await pause(300);
  await post('settings-backup/restore', file);
  look.finish();
  setup.finish();
  assert.equal((await look.answer).status, 200);
  assert.deepEqual((await get('state')).look, { fir: 'slim', height: 1.2, baubles: true }, 'it is on the tree there is now');
  assert.deepEqual(kept('look'), { fir: 'slim', height: 1.2, baubles: true });
  const { status, error } = await setup.answer;
  assert.deepEqual([status, error], [409, 'changed meanwhile']);
  assert.equal(kept('strings').length, strings.length);
});

test('films of a scan go with other strings, also half of one, and one that nobody has in a list', { timeout: 120000 }, async () => {
  const FILM = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypisom'), Buffer.alloc(5000)]);
  const films = () =>
    fs.readdirSync(DATA, { recursive: true }).filter(file => /scans/.test(file) && /\.video|v1|old/.test(file));
  const leave = file => {
    fs.mkdirSync(path.dirname(path.join(DATA, file)), { recursive: true });
    fs.writeFileSync(path.join(DATA, file), FILM);
  };
  const file = await get('settings-backup');
  const { id } = await post('scan/video', { name: 'tree.mp4', size: 2 * FILM.length });
  const bytes = { 'content-type': 'application/octet-stream' };
  assert.equal((await home.raw('POST', `/api/scan/upload?id=${id}&at=0`, bytes, FILM)).status, 200);
  await post('settings-backup/restore', file);
  assert.deepEqual(films(), [path.join('scans', `${id}.video`)], 'with the same strings it goes on where it was');
  // Another piece is on its way, and in other folders there is something left of earlier times.
  const piece = halfSent(`scan/upload?id=${id}&at=${FILM.length}`, FILM, bytes);
  const isOver = piece.answer.then(({ status }) => assert.notEqual(status, 200), () => {});
  for (const left of ['trees/9/scans/old.video', 'trees/4/scans/v1.video']) leave(left);
  const [first] = file.trees;
  await post('settings-backup/restore', { ...file, trees: [{ ...first, strings: first.strings.slice(1) }] });
  piece.finish();
  await isOver;
  await eventually('nothing is left', () => !films().length, 20000, () => films().join());
  await pause(500);
  assert.deepEqual(films(), []);

  leave('scans/old.video');
  leave('trees/9/scans/old.video');
  await stop(home.server);
  home = await start();
  await eventually('nor after a start', () => !films().length, 20000, () => films().join());
  await post('settings-backup/restore', file);
});

test('whoever could not go back afterwards is told before, and is offered nothing then', { timeout: 60000 }, async () => {
  const file = await get('settings-backup');
  assert.equal((await post('settings-backup/check', file)).no_way_back, null);
  assert.ok(await get('settings-backup/before'));
  // As somebody may have written it by hand.
  const profiles = path.join(DATA, 'profiles.json');
  fs.writeFileSync(profiles, JSON.stringify([{ id: 'mine', name: 'Mine', effect: 'candles', params: {} }]));
  const { no_way_back: obstacle } = await post('settings-backup/check', file);
  assert.equal(obstacle.part, 'profiles');
  assert.ok(obstacle.reason);
  const { status } = await home.post('settings-backup/undo', { saved: kept('before_restore').saved });
  assert.equal(status, 200, 'that one is still the one before');
  fs.writeFileSync(profiles, JSON.stringify([{ id: 'mine', name: 'Mine', effect: 'candles', params: {} }]));
  await post('settings-backup/restore', file);
  assert.equal(await get('settings-backup/before'), null);
  await post('settings-backup/restore', file);
});

test('with a password it takes the sign-in, and the password that is set stays', { timeout: 120000 }, async () => {
  const file = await get('settings-backup');
  const json = { 'content-type': 'application/json' };
  const set = await home.raw('POST', '/api/password', json, JSON.stringify({ password: 'long enough' }));
  const cookie = set.headers['set-cookie'][0].split(';')[0];
  const { password } = kept('settings');
  assert.ok(password);
  for (const [method, what, body] of [
    ['GET', '', ''],
    ['GET', '/before', ''],
    ['POST', '/check', JSON.stringify(file)],
    ['POST', '/restore', JSON.stringify(file)],
    ['POST', '/undo', '{}'],
  ]) {
    assert.equal((await home.raw(method, `/api/settings-backup${what}`, json, body)).status, 401, what);
  }
  const { status, body: text } = await home.raw('GET', '/api/settings-backup', { cookie });
  assert.equal(status, 200);
  assert.ok(!text.includes(password.hash) && !text.includes('"password"'));
  // Restoring leaves whoever does it signed in.
  assert.equal((await home.raw('POST', '/api/settings-backup/restore', { ...json, cookie }, text)).status, 200);
  assert.deepEqual(kept('settings').password, password);
  assert.ok(!fs.readFileSync(path.join(DATA, 'before_restore.json'), 'utf8').includes(password.hash));
  assert.equal((await home.raw('GET', '/api/state', { cookie })).status, 200);
});
