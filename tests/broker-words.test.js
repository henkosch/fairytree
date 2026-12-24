/* What a broker and Home Assistant are told, piece by piece (server/home-assistant/). With a broker, all together:
 * home-assistant.real.js. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { LANGUAGES, distinct, openNames } from '../server/home-assistant/names.js';
import { nowPlaying, wordsIn } from '../server/home-assistant/now-playing.js';
import { lightOrder } from '../server/home-assistant/orders.js';
import { openBrokerSettings } from '../server/home-assistant/settings.js';
import { stateOf } from '../server/home-assistant/state.js';
import { topicsOf } from '../server/home-assistant/topics.js';
import { openWaiting } from '../server/home-assistant/waiting.js';
import { shows } from '../web/shared/catalogue.js';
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
  const code = fs.readdirSync(folder).map(file => fs.readFileSync(path.join(folder, file), 'utf8')).join('\n');
  const { default: texts } = await import('../web/locales/en/entities.js');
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
  for (const text of ['', 'maybe', '5', 'null', '{']) assert.throws(() => lightOrder(text), { status: 400 }, text);
});

/** Two names for each kind, and the words as their keys. */
const names = {
  shows: named('Snow'),
  groups: named('Party'),
  music: named('Marbles'),
  none: 'No group',
  words: wordsIn(key => key.replace('entities.', '')),
};
const NOTHING_COVERS = { live: false, music: false, received: { shown: false }, music_device: { on: false, effect: '0', shown: false } };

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
    music_device: { on: true, effect: '0' },
  };
  const all = { state: 'ON', brightness: 40, effect: 'Snow', show: '0', playing: 'Snow', by: 'group', by_text: 'by_group', group: 'Party', timetable: 'ON', lights: 'ON', music: 'ON', music_effect: 'Marbles' };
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
  assert.equal(said({ live: true, music: true }), 'by_music,music,by_music', 'the page does not say which');
  assert.equal(said({ received: { shown: true } }), 'by_program,program,by_program');
  assert.equal(said({ music_device: { effect: '0', shown: true } }), 'Marbles,music,by_music');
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
  const waiting = openWaiting(async order => {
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
