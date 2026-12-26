/* What a broker and Home Assistant are told, piece by piece (server/home-assistant/). With a broker, all together:
 * home-assistant.real.js. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { deviceOf } from '../server/home-assistant/device.js';
import { LANGUAGES, distinct, openNames } from '../server/home-assistant/names.js';
import { nowPlaying, wordsIn } from '../server/home-assistant/now-playing.js';
import { lightOrder } from '../server/home-assistant/orders.js';
import { openPictures } from '../server/home-assistant/picture.js';
import { openBrokerSettings } from '../server/home-assistant/settings.js';
import { stateOf } from '../server/home-assistant/state.js';
import { topicsOf } from '../server/home-assistant/topics.js';
import { openOrderQueue } from '../server/home-assistant/order-queue.js';
import { find, shows } from '../effects/engine/catalogue/catalogue.js';
import { eventually, settled } from './help/wait.js';

const named = (...names) => names.map((name, i) => ({ id: `${i}`, name }));
const namesIn = list => list.map(({ name }) => name);

test('every name is there once: the first keeps it, and a number takes the name of nobody else', () => {
  assert.deepEqual(namesIn(distinct(named('Snow', 'Snow', 'Snow 2', 'Snow'))), ['Snow', 'Snow 3', 'Snow 2', 'Snow 4']);
  assert.deepEqual(namesIn(distinct(named('None', 'NONE', 'snow'))), ['None 2', 'NONE 2', 'snow']);
  assert.deepEqual(namesIn(distinct(named('No group', 'Party'), ['No group'])), ['No group 2', 'Party']);
});

test('all shows that come with the program have a name of their own, in every language', async () => {
  for (const language of LANGUAGES) {
    const names = await openNames(language);
    const list = names.ofShows(shows());
    assert.equal(list.length, shows().length);
    assert.deepEqual(
      namesIn(list).filter(name => /\u00ad|^effects\.|^r-/.test(name)),
      [],
    );
    const numbered = namesIn(list).filter(name => / \d+$/.test(name));
    assert.deepEqual(numbered, [], 'two of ours are called the same');
  }
});

test('trees are called as on the page, and a single one is the tree', async () => {
  const names = await openNames('hu');
  assert.equal(names.ofTree([{ id: '1' }], '1'), 'Karácsonyfa');
  const two = [{ id: '1' }, { id: '3', name: 'Előszoba' }, { id: '4' }];
  assert.deepEqual(
    two.map(({ id }) => names.ofTree(two, id)),
    ['1. fa', 'Előszoba', '3. fa'],
  );
});

test('the texts for Home Assistant are all used', async () => {
  const folder = path.join(import.meta.dirname, '..', 'server', 'home-assistant');
  const code = fs.readdirSync(folder).filter(file => file.endsWith('.js')).map(file => fs.readFileSync(path.join(folder, file), 'utf8')).join('\n');
  const { default: texts } = await import('../shared/locales/en/entities.js');
  assert.deepEqual([...new Set([...code.matchAll(/'entities\.(\w+)'/g)].map(([, key]) => key))].sort(), Object.keys(texts).sort());
});

test('what is asked of the light, in the words of Home Assistant and in plain ones', () => {
  assert.deepEqual(lightOrder('{"state":"ON","brightness":40,"effect":"Candles","transition":2}'), {
    on: true,
    brightness: 40,
    effect: 'Candles',
  });
  assert.deepEqual(lightOrder(' off '), { on: false });
  assert.deepEqual(lightOrder('{"brightness":300}'), { brightness: 100 });
  assert.deepEqual(lightOrder('{"brightness":"much","effect":null}'), {});
  assert.deepEqual(lightOrder('{"state":"ON","flash":20}'), { on: true, seconds: 20 });
  // Rather nothing than a party that never ends.
  assert.deepEqual(lightOrder('{"flash":0}'), { seconds: 0 }, 'back now');
  for (const flash of [-1, 1.5, 3601, '"long"', 'null'])
    assert.throws(() => lightOrder(`{"effect":"Candles","flash":${flash}}`), { status: 400 }, `${flash}`);
  for (const text of ['', 'maybe', '5', 'null', '{']) assert.throws(() => lightOrder(text), { status: 400 }, text);
});

/** Two names for each kind, and the words as their keys. */
const names = {
  shows: named('Snow'),
  groups: named('Party'),
  none: 'No group',
  words: wordsIn(key => key.replace('entities.', '')),
};
const NOTHING_COVERS = { live: false, received: { shown: false } };

test('the state in the words of Home Assistant', () => {
  const strings = (...oks) => oks.map(ok => ({ ok }));
  const tree = {
    ...NOTHING_COVERS,
    by: 'group',
    show: { id: '0' },
    brightness: 40,
    rotate: true,
    group: '0',
    timetable: { on: true, slots: [{}] },
    strings: strings(true, true),
  };
  const all = { state: 'ON', brightness: 40, effect: 'Snow', show: '0', playing: 'Snow', by: 'group', by_text: 'by_group', group: 'Party', timetable: 'ON', lights: 'ON' };
  assert.deepEqual(stateOf(tree, names), all);
  const dark = { ...tree, by: 'hand', show: { id: null }, rotate: false, timetable: { on: true, slots: [] }, strings: strings(true, false) };
  const nothing = { state: 'OFF', effect: null, show: null, playing: 'off', by: 'hand', by_text: 'by_hand', group: 'No group', timetable: null, lights: 'OFF' };
  assert.deepEqual(stateOf(dark, names), { ...all, ...nothing });
  assert.equal(stateOf({ ...tree, strings: strings(true, null) }, names).lights, null, 'one was not asked yet');
  assert.equal(stateOf({ ...tree, show: { id: 'a pattern' } }, names).effect, null);
});

test('what plays, and who decided that', () => {
  const tree = { ...NOTHING_COVERS, show: { id: '0' }, by: 'timetable' };
  const said = changes => Object.values(nowPlaying({ ...tree, ...changes }, names)).join();
  assert.equal(said({}), 'Snow,timetable,by_timetable');
  assert.equal(said({ show: { id: null } }), 'off,timetable,by_timetable', 'the timetable has them off');
  assert.equal(said({ live: true }), 'by_program,program,by_program', 'somebody tries an effect of their own');
  assert.equal(said({ received: { shown: true } }), 'by_program,program,by_program');
  for (const phase of ['playing', 'paused']) assert.equal(said({ light_show: { phase } }), 'by_program,program,by_program');
  assert.equal(said({ light_show: { phase: 'making' } }), 'Snow,timetable,by_timetable');
  assert.equal(said({ moment: { left_s: 5, covers: true } }), 'Snow,moment,by_moment');
  assert.equal(said({ moment: { left_s: 5, covers: false } }), 'Snow,timetable,by_timetable', 'it is only dimmer');
  assert.deepEqual(nowPlaying({ ...tree, show: { id: 'a pattern' } }, names), { playing: null, by: null, by_text: null });
});

test('orders are known by their topic', () => {
  const { orderIn } = topicsOf('0a1b2c3d');
  assert.deepEqual(orderIn('magic-fairy-tree/0a1b2c3d/2/group/set'), { tree: '2', what: 'group/set' });
  assert.deepEqual(orderIn('magic-fairy-tree/0a1b2c3d/2/set'), { tree: '2', what: 'set' });
  assert.equal(orderIn('magic-fairy-tree/another/2/set'), null);
});

test('the token of Home Assistant is for this program alone, and not for those it starts', async () => {
  Object.assign(process.env, { TREE_HOME_ASSISTANT: 'only', SUPERVISOR_TOKEN: 'made-up-token' });
  try {
    const { isApp } = await import('../server/home-assistant/supervisor.js');
    assert.equal(isApp(), true);
    assert.equal(process.env.SUPERVISOR_TOKEN, undefined);
  } finally {
    delete process.env.TREE_HOME_ASSISTANT;
  }
});

test('orders are done one after the other, and of far too many the newest', async () => {
  const done = [];
  const waiting = openOrderQueue(async order => {
    await null;
    done.push(order);
  });
  for (const order of ['effect', 'group']) assert.equal(waiting.add(order), true);
  assert.deepEqual(done, [], 'the second does not overtake the first');
  /** That one is done, and it waits for nothing any more: only then the next one begins at once. */
  async function restAfter(last) {
    await eventually('it is done', () => done.at(-1) === last);
    await settled();
  }
  await restAfter('group');
  assert.deepEqual(done, ['effect', 'group']);
  for (let i = 0; i < 500; i++) waiting.add(i);
  await restAfter(499);
  assert.deepEqual([done.at(-1), done.length], [499, 2 + 1 + 100]);
  waiting.add('begun already');
  waiting.add('too late');
  waiting.forget();
  await settled();
  assert.equal(done.at(-1), 'begun already');
});

test('settings written by hand: what cannot be is as good as not there, and the home keeps its name', () => {
  const files = { mqtt: { on: true, address: 'broker.lan', port: 'x', language: '../en', home: '0a1b2c3d', told: ['1'] } };
  const store = {
    read: name => files[name],
    write(name, value) {
      files[name] = value;
    },
  };
  const settings = openBrokerSettings(store);
  const { on, address, port, language, home } = settings.now();
  assert.deepEqual([on, address, port, language, home], [true, 'broker.lan', 1883, 'en', '0a1b2c3d']);
  settings.change({ name: 'fairy', password: 'secret', home: 'ffffffff', told: [], more: 1, toString: 1 });
  assert.deepEqual([files.mqtt.home, files.mqtt.told, files.mqtt.more], ['0a1b2c3d', ['1'], undefined]);
  assert.ok(!Object.hasOwn(files.mqtt, 'toString'));
  settings.change({ on: false });
  assert.equal(files.mqtt.password, 'secret');
  assert.throws(() => settings.change({ address: 'other.lan' }), { message: 'password again' });
  assert.throws(() => settings.change({ name: '' }), { message: 'name' });
  settings.change({ password: null, address: 'other.lan' });
  assert.ok(!('password' in files.mqtt));
});

/** An entity ID as Home Assistant makes it of a name: `slugify` in homeassistant/util/__init__.py. */
const slug = name => name.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '_');

test('the guide calls every part as it is called in Home Assistant', async () => {
  for (const [language, file] of [['en', 'home-assistant.md'], ['hu', 'home-assistant.hu.md']]) {
    const { text, ...others } = await openNames(language);
    const guide = fs.readFileSync(path.join(import.meta.dirname, '..', 'docs', file), 'utf8');
    const topics = topicsOf('0a1b2c3d').ofTree('1');
    const { components } = deviceOf({ topics, status: '', name: '', effects: [], groups: [], text, version: '1' });
    const its = slug(others.ofTree([{ id: '1' }], '1'));
    const parts = Object.values(components).filter(({ unique_id: id }) => id);
    const ids = parts.map(({ platform, name }) => `${platform}.${its}${name ? `_${slug(name)}` : ''}`);
    const used = guide.match(new RegExp(`\\b(${parts.map(one => one.platform).join('|')})\\.${its}\\w*`, 'g'));
    assert.ok(used.length > 10);
    for (const id of used) assert.ok(ids.includes(id), `${file}: there is no ${id}`);
    for (const { name } of parts) assert.ok(!name || guide.includes(`| ${name} |`), `${file}: ${name}`);
  }
});

/** The description of a tree with these names, in a language. */
async function described(language, { groups = [], name = 'The tree', ...more } = {}) {
  const { text } = await openNames(language);
  const topics = topicsOf('0a1b2c3d').ofTree('2');
  return deviceOf({ topics, status: 'status', name, effects: [], groups, text, version: '1', ...more });
}

test('a part is known by the same id for ever: whoever has it in an automation keeps it', async () => {
  // Those of the first version that was in anybody's home. Never change one, whatever the part is called.
  const KINDS = { light: 'light', group: 'select', next: 'button', timetable: 'switch', follow: 'button', lights: 'binary_sensor' };
  for (const language of LANGUAGES) {
    const { device, components } = await described(language);
    assert.deepEqual(device.identifiers, ['magic-fairy-tree-0a1b2c3d-2']);
    for (const [id, platform] of Object.entries(KINDS)) {
      assert.equal(components[id].unique_id, `magic-fairy-tree-0a1b2c3d-2-${id}`);
      assert.equal(components[id].platform, platform);
    }
    // Those that are gone are taken away by a word of nothing but their platform.
    assert.deepEqual([components.music, components.music_effect], [{ platform: 'switch' }, { platform: 'select' }]);
    const called = Object.values(components).filter(part => part.unique_id).map(part => part.name);
    assert.equal(new Set(called).size, called.length, `${language}: two parts are called the same`);
  }
});

test('the word for no group stays, for automations choose it by that', async () => {
  const words = await Promise.all(['en', 'hu', 'de'].map(async language => (await openNames(language)).text('entities.no_group')));
  assert.deepEqual(words, ['No group', 'Nincs váltakozás', 'Keine Gruppe']);
});

test('the blueprint asks for exactly what it uses, and says it as the light understands it', async () => {
  const file = path.join(import.meta.dirname, '..', 'packaging', 'homeassistant', 'blueprints', 'automation', 'moment.yaml');
  const text = fs.readFileSync(file, 'utf8');
  const [, inputs] = /\n {2}input:\n([^]*?)\n\n/.exec(text);
  const asked = [...inputs.matchAll(/^ {4}(\w+):$/gm)].map(([, name]) => name);
  const used = [...text.matchAll(/!input (\w+)/g)].map(([, name]) => name);
  assert.deepEqual(asked, used);
  // A name would be right in one language only.
  const [, effect] = /\n {4}effect:\n[^]*?default: (\S+)\n/.exec(text);
  assert.ok(find(effect), `${effect} is no id`);
});

test('the picture of an own effect is found also when the home was opened anew', () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'tree-stills-'));
  fs.writeFileSync(path.join(folder, 'p-new.jpg'), 'a picture');
  const ownWith = (...ids) => ({ has: id => ids.includes(id), clips: () => Object.fromEntries(ids.map(id => [id, 5])) });
  const home = { own: ownWith('p-old') };
  const pictures = openPictures({ home, ownClips: folder });
  const plain = pictures.of({ show: 'p-new', by: 'hand' });
  // Settings were restored from a file: it is the same home with other parts.
  home.own = ownWith('p-new');
  const own = pictures.of({ show: 'p-new', by: 'hand' });
  assert.notEqual(own.key, plain.key);
  assert.equal(String(pictures.read(own)), 'a picture');
  fs.rmSync(folder, { recursive: true, force: true });
  assert.deepEqual(pictures.read(own), pictures.read(plain), 'gone in the meantime: never nothing');
});
