/* Whatever somebody can set is in the file with all settings, and comes back on an empty
 * computer. Whoever adds a setting has to say here how it is set (SET), or why it is none
 * (NO_SETTING): the test looks into the schemas for every request there is, and for every
 * part of one. It does not have to know which files the settings are kept in. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test, { after, before } from 'node:test';
import * as schemas from '../server/api/schemas/index.js';
import { made } from './help/made-up-tree.js';
import { DATA, start, stop } from './help/run-server.js';
import { eventually } from './help/wait.js';

const ROUTES = path.join(import.meta.dirname, '..', 'server', 'api', 'routes');
const lamps = [made(1), made(2)];
const strings = lamps.map(({ address, id }, i) => [{ name: `String ${i + 1}`, driver: 'govee', address, id, leds: 200 }]);
const MARKS = [0, 30, 58, 84, 108, 130, 150, 168, 184, 198];
const slot = { id: 's-1', days: [2, 5], start: '18:30', play: { group: 'favourites' }, every_min: 7, brightness: 55 };
const LAYERS = [{ block: 'rings', size: 1.5 }];

/** Each is another value than the usual one. An array of bodies is sent one after the other. */
const SET_ON_EACH_TREE = {
  look: [{ fir: 'spruce', baubles: false, table: true, height: 0.9, width: 0.6 }],
  received: [{ on: false, port: 5123 }],
  timetable: [{ on: false, slots: [slot] }],
  rotate: [{ on: true, group: 'g-party' }],
  lights: [{ brightness: 45, fps: 15, flashing: false }],
  microphone: [{ sensitivity: 0.4, device: '0a1b2c' }],
};
const SET = {
  tree: [{ name: 'Balcony' }, { id: '1', name: 'Living room' }],
  setup: [],                     // they need the revision: below
  'scan/by_hand': [{ strings: [MARKS], clockwise: true }],
  profile: [{ name: 'Blue candles', effect: 'candles', params: { count: 9 } }],
  recipe: [{ name: 'Lake', mood: 'calm', layers: LAYERS }],
  group: [{ name: 'Evening', shows: ['candles', 'aurora'] }],
  favourite: [{ id: 'aurora', on: true, group: 'favourites' }],
  mqtt: [{ language: 'de' }],
  ...SET_ON_EACH_TREE,
};
/** Requests that set nothing, or something that is left out of the file on purpose. */
const NO_SETTING = {
  show: 'what is on just now',
  next: 'what is on just now',
  moment: 'what is on for some seconds',
  remove: 'takes something away',
  'tree/remove': 'takes something away',
  clip: 'a film: left out',
  password: 'left out: it stays as it is on each computer',
  'sign-out': 'about the browser',
  sound: 'what a page hears in a moment',
  'stream/here': 'who is there just now',
  'live/begin': 'pictures of a moment',
  'live/pictures': 'pictures of a moment',
  'live/stop': 'pictures of a moment',
  'light-shows/play': 'what is on just now',
  'light-shows/still': 'what is on just now',
  'light-shows/pause': 'what is on just now',
  'light-shows/stop': 'what is on just now',
  'light-shows/listener': 'kept by each device itself',
  'light-shows/listeners': 'kept by each device itself',
  'light-shows/measure': 'only beeps',
  'setup/maps': 'makes a layout, as the setup does',
  'setup/search': 'only looks',
  'setup/blink': 'only blinks',
  'scan/pattern': 'what is on just now',
  'scan/point': 'what is on just now',
  'scan/remove': 'takes something away',
  'scan/settle': 'makes a layout, as the setup does',
  'scan/use': 'makes a layout, as the setup does',
  'scan/back': 'makes a layout, as the setup does',
  'scan/video': 'a film: left out',
  'scan/upload': 'a film: left out',
  'settings-backup/check': 'the file itself',
  'settings-backup/restore': 'the file itself',
  'settings-backup/undo': 'the file itself',
};
/** Parts of the requests above that say how something is set, and are no setting themselves. */
const NOT_KEPT = {
  lights: ['on'],                // what is on just now
  received: ['resume'],          // about pictures of a moment
  timetable: ['slot', 'remove', 'was', 'follow', 'copy'],
  tree: ['sample'],              // makes a look and a layout
  setup: ['revision', 'strings', 'wound', 'anew'],           // set below
  'scan/by_hand': ['stacked', 'width'],                      // how the layout is made
  group: ['id'], profile: ['id'], recipe: ['id', 'flashes'], // which one; and what is found out anew
  mqtt: ['on', 'automatic', 'address', 'port', 'tls', 'name', 'password'],         // left out: it stays as it is
};
/** Of a home, not a setting: what is on, what was found out, and what is left out on purpose. */
const OTHER_FILES = /^(?:trees[\\/]\d+[\\/])?(?:show|flashing|own_effects|before_restore|together|scans[\\/].*)\.json$/;
const LEFT_OUT = { settings: ['password', 'names'], mqtt: ['home', 'told'] };

/** What stands between the brace at `from` and the one that closes it, cut at the commas in between. */
function partsIn(text, from) {
  const parts = [''];
  let depth = 0;
  for (const letter of text.slice(from)) {
    if ('{['.includes(letter)) depth++;
    if ('}]'.includes(letter)) depth--;
    if (!depth) break;
    if (letter === ',' && depth === 1) parts.push('');
    else parts[parts.length - 1] += letter;
  }
  return parts.map(part => /[\w$]+/.exec(part)?.[0]).filter(Boolean);
}
/** Every request that changes something, with the parts of its body as far as its route names them: { name: [parts] }. */
function requestsInSource() {
  const names = Object.keys(schemas.requests).map(request => /^POST \/api\/(.+)/.exec(request)?.[1]).filter(Boolean);
  const found = Object.fromEntries(names.map(name => [name, []]));
  for (const file of fs.readdirSync(ROUTES)) {
    const text = fs.readFileSync(path.join(ROUTES, file), 'utf8');
    for (const { 1: name, index } of text.matchAll(/\.post\('\/([\w/-]+)'/g)) {
      const [line] = text.slice(index).trimStart().split('\n');
      const body = line.indexOf('body: {');
      found[name] = body < 0 ? [] : partsIn(line, body + 'body: '.length);
    }
  }
  return found;
}

/** The parts of its body by the description of the web API. */
function describedParts(name) {
  const { body = {} } = schemas.requests[`POST /api/${name}`];
  const { properties = {} } = body.$ref ? schemas.shared.find(({ $id }) => body.$ref === `${$id}#`) : body;
  return Object.keys(properties);
}

let home;
before(() => Promise.all(lamps.map(lamp => lamp.power())));
after(() => Promise.all(lamps.map(lamp => lamp.power(false))));
async function post(what, body, tree) {
  const answer = await home.post(what, body, tree);
  assert.equal(answer.status, 200, `${what}: ${JSON.stringify(answer)}`);
  return answer;
}
/** Every file of the data folder that holds a setting, without what is no setting in it. */
function settingsInFiles() {
  const names = fs.readdirSync(DATA, { recursive: true }).filter(file => /\.json$/.test(file) && !OTHER_FILES.test(file));
  const all = names.sort().map(file => {
    const name = file.replace(/\.json$/, '').replaceAll('\\', '/');
    const value = JSON.parse(fs.readFileSync(path.join(DATA, file), 'utf8'));
    // Of the timetable what somebody set; the rest is where it is just now.
    if (name.endsWith('timetable')) return [name, { on: value.on, slots: value.slots }];
    if (name === 'mqtt') return [name, { language: value.language }];
    const isKept = ([key]) => !LEFT_OUT[name]?.includes(key);
    if (Array.isArray(value)) return [name, value.map(({ flashes, ...one }) => one)];
    return [name, Object.fromEntries(Object.entries(value).filter(isKept))];
  });
  return Object.fromEntries(all);
}

test('every request that sets something is known here, with every part of it', () => {
  const requests = requestsInSource();
  assert.ok(Object.keys(requests).length > 25 && requests.microphone.includes('device'), 'the source was read');
  const known = name => name in SET || name in NO_SETTING;
  const forgotten = Object.keys(requests).filter(name => !known(name));
  assert.deepEqual(forgotten, [], 'say in SET how it is set, or in NO_SETTING why it is no setting');
  // Not every part stands in the source where it is found: those are in the description.
  for (const [name, parts] of Object.entries(requests)) {
    const described = describedParts(name);
    assert.deepEqual(parts.filter(part => !described.includes(part)), [], `POST ${name}: missing in server/api/schemas`);
  }
  for (const [name, bodies] of Object.entries(SET)) {
    const said = new Set([...bodies.flatMap(Object.keys), ...(NOT_KEPT[name] ?? [])]);
    const missing = describedParts(name).filter(part => !said.has(part));
    assert.deepEqual(missing, [], `POST ${name}: set it in SET, or name it in NOT_KEPT`);
  }
});

test('everything that can be set is saved, and comes back on an empty computer', { timeout: 180000 }, async () => {
  home = await start();
  fs.mkdirSync(path.join(DATA, 'effects'), { recursive: true });
  const effect = `import { paintBy } from 'magic-fairy-tree';
export default { title: 'Snow', defaults: { pace: 2 }, colors: (t, s) => paintBy(s, () => [90, 20, 0]) };\n`;
  fs.writeFileSync(path.join(DATA, 'effects', 'snow.js'), effect);
  for (const body of SET.tree) await post('tree', body);
  for (const [i, its] of strings.entries()) {
    const { revision } = await home.get('setup', i + 1);
    await post('setup', { revision, strings: its, wound: { turns: 7, from: 'top', stacked: true } }, i + 1);
  }
  for (const [name, bodies] of Object.entries(SET)) {
    if (name in SET_ON_EACH_TREE || name === 'tree') continue;
    for (const body of bodies) await post(name, body);
  }
  for (const [name, bodies] of Object.entries(SET_ON_EACH_TREE)) {
    for (const tree of [1, 2]) for (const body of bodies) await post(name, body, tree);
  }
  const wanted = settingsInFiles();
  assert.ok(wanted['trees/2/tree'].microphone.device && wanted.settings.microphone.device, 'there is something to be saved');
  const file = await home.get('settings-backup');
  assert.ok(file.trees, JSON.stringify(file));
  await stop(home.server);

  fs.rmSync(DATA, { recursive: true, force: true, maxRetries: 10 });
  home = await start();
  await post('settings-backup/restore', file);
  assert.deepEqual(settingsInFiles(), wanted);
  assert.equal(fs.readFileSync(path.join(DATA, 'effects', 'snow.js'), 'utf8'), effect);
  // And it holds, not only in the files.
  for (const tree of [1, 2]) {
    const { sensitivity, device } = (await home.state(tree)).microphone;
    assert.deepEqual([{ sensitivity, device }], SET.microphone);
    assert.equal((await home.state(tree)).brightness, 45);
  }
  await eventually('and the strings play', async () => (await home.playing(2)).strings.length === 1);
});
