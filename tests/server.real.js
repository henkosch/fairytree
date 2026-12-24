/* The whole program as a new user meets it: no settings, no lights. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { DATA, start, stop } from './help/run-server.js';
import { eventually, pause } from './help/wait.js';

test('starts with nothing, plays, does what it is asked, and goes on after a crash', { timeout: 120000 }, async () => {
  const first = await start();
  const { post } = first;
  const state = await first.playing();
  assert.equal(state.show.id, 'blades');
  assert.deepEqual(
    state.strings.map(s => [s.driver, s.leds, s.points, s.ok]),
    [
      ['simulated', 200, 200, true],
      ['simulated', 200, 200, true],
    ],
  );
  assert.ok(!fs.existsSync(DATA), 'nothing is written until there is something to keep');
  assert.equal((await fetch(first.url)).status, 200);

  const nested = '['.repeat(40000) + ']'.repeat(40000);
  const odd = await post(
    'show',
    `{"id":"sea","params":{"wave_s":${nested},"nothing_of_it":1,"seed":"x","__proto__":{"a":1},"constructor":2}}`,
  );
  // Only what the effect has.
  assert.equal(odd.status, 200);
  assert.equal(odd.show.id, 'sea');
  assert.deepEqual(odd.show.params, {});
  for (const deep of [nested, '{"a":1}', '[[1]]', '"x"'])
    assert.equal((await post('show', `{"id":"levels","params":{"values":${deep}}}`)).status, 400);

  assert.equal((await post('show', { id: 'aurora', params: { low_s: 5 } })).show.id, 'aurora');
  const { since } = (await first.state()).show;
  assert.deepEqual((await post('show', { id: 'aurora', params: { low_s: 6 } })).show, {
    id: 'aurora',
    params: { low_s: 6 },
    since,
    fade_s: 1,
  });
  assert.deepEqual((await post('favourite', { id: 'snow', on: true })).favourites, ['snow']);
  assert.deepEqual((await post('favourite', { id: 'aurora', on: true })).favourites, ['snow', 'aurora']);
  assert.deepEqual((await post('favourite', { id: 'snow', on: false })).favourites, ['aurora']);
  assert.equal((await post('next', {})).show.id, 'aurora', 'nobody takes turns');
  const rotating = await post('rotate', { on: true });
  // One alone has nobody to change with.
  assert.ok(rotating.rotate);
  assert.equal(rotating.next_s, null);
  assert.ok((await post('favourite', { id: 'snow', on: true })).next_s > 100, 'a favourite is on: it gets its turn');
  await post('favourite', { id: 'snow', on: false });

  for (const bad of [{ id: 'nonsense' }, {}, '{', '5', { id: 'aurora', params: [1] }, { id: ['aurora'] }])
    assert.equal((await post('show', bad)).status, 400, JSON.stringify(bad));
  assert.equal((await post('favourite', { id: '__proto__', on: true })).status, 400);
  for (const bad of [0, 12, '20', null, 60]) assert.equal((await post('lights', { fps: bad })).status, 400, String(bad));
  assert.equal((await first.state()).fps, 30);
  assert.equal((await post('lights', { fps: 20 })).fps, 20);
  assert.equal((await post('nonsense', {})).status, 404);
  assert.equal((await first.state()).show.id, 'aurora');

  const log = await (await fetch(first.url + 'api/log')).text();
  assert.match(log, /^version /);
  assert.match(log, /show aurora/);
  // People copy it from the console, too.
  for (const text of [log, first.said()]) assert.doesNotMatch(text, /\d+\.\d+\.\d+\.\d+/);

  await eventually('tuning is saved, a second later', () =>
    fs.readFileSync(path.join(DATA, 'show.json'), 'utf8').includes('"low_s": 6'),
  );
  await stop(first.server);
  const second = await start();
  const again = await second.playing();
  assert.deepEqual(again.show, { id: 'aurora', params: { low_s: 6 }, since, fade_s: 1 });
  assert.deepEqual(again.favourites, ['aurora']);
  assert.equal(again.rotate, true);
  assert.equal(again.fps, 20);
  await eventually('it plays at that pace', async () => (await second.state()).strings.every(({ fps }) => Math.abs(fps - 20) <= 2));
  assert.equal((await second.post('show', { id: null })).show.id, null);
  await stop(second.server);
});

test('what somebody sets and cannot be saved is an error, and is as before', { timeout: 120000 }, async () => {
  const { server, post, state } = await start('--no-players');
  const tree = (await post('tree', { name: 'The other one' })).saved;
  const { saved: profile } = await post('profile', { name: 'Slow', effect: 'candles', params: { count: 9 } });
  await eventually('the profile is measured', async () => 'flashes' in (await state()).profiles[0]);
  await post('favourite', { id: profile, on: true });
  const slot = { id: 'all', days: [1, 2, 3, 4, 5, 6, 7], start: '00:00', play: { show: 'snow' }, brightness: 70 };
  for (const id of [undefined, tree]) await post('timetable', { on: true, slot }, id);
  // Nothing can be written over a folder, just as on a full disk.
  const inTheWay = ['settings.json.bak', 'timetable.json', 'favourites.json', 'profiles.json', 'recipes.json'];
  const inTheOther = ['tree.json', 'timetable.json'].map(name => path.join('trees', tree, name));
  const folders = [...inTheWay, ...inTheOther].map(name => path.join(DATA, name + '.tmp'));
  const ofTheTree = [
    ['lights', { brightness: 35 }],
    ['timetable', { on: false }], ['timetable', { slot: { ...slot, id: 'b' } }], ['timetable', { remove: 'all' }],
    ['received', { on: true }], ['received', { port: 5000 }], ['microphone', { device: '0a1b2c' }], ['microphone', { sensitivity: 1 }],
    ['rotate', { on: true }],
  ];
  const ofTheHome = [
    ['lights', { flashing: false }], ['lights', { fps: 10 }],
    ['favourite', { id: 'sea', on: true }], ['group', { name: 'Mine', shows: ['sea'] }],
    ['profile', { id: profile, name: 'Fast' }], ['recipe', { name: 'Lab', layers: [{ block: 'rings' }] }],
    ['remove', { id: profile }], ['password', { password: null }],
  ];
  const told = async id => {
    const { shown_s, timetable, unsaved, ...rest } = await state(id);
    return { ...rest, timetable: { ...timetable, next: null } };
  };
  // The brightness of a moment ago may still wait for its turn, so that takes up to a second.
  const saysUnsaved = (id, what) => eventually(`not saved: ${what}`, async () => (await state(id)).unsaved.join() === what);
  for (const [id, changes] of [[tree, ofTheTree], [undefined, [...ofTheTree, ...ofTheHome]]]) {
    const before = await told(id);
    for (const folder of folders) fs.mkdirSync(folder);
    for (const [what, change] of changes) {
      const { status, error } = await post(what, change, id);
      assert.deepEqual([status, error], [507, 'not saved'], `${what} ${JSON.stringify(change)}`);
      // Only what is darker or calmer holds all the same.
      if (change.brightness) {
        before.brightness = change.brightness;
        before.timetable.by_hand = true;                   // it is not what the timetable wants
      }
      if (change.flashing === false) {
        before.flashing = false;
        before.show.fade_s = 1.5;                          // so slow that it is no flash
      }
      assert.deepEqual(await told(id), before, `${what} ${JSON.stringify(change)}`);
    }
    await saysUnsaved(id, 'brightness');
    // What is on just now is another thing: the lights do what they are told.
    assert.equal((await post('show', { id: 'aurora' }, id)).show.id, 'aurora');
    for (const folder of folders) fs.rmdirSync(folder);
    for (const [what, change] of changes) assert.equal((await post(what, change, id)).status, 200, what);
    await saysUnsaved(id, '');
  }
  await stop(server);
  fs.rmSync(DATA, { recursive: true });
});

test('two people at the same entry of the timetable: the second one hears of the first', { timeout: 120000 }, async () => {
  const { server, post } = await start('--no-players');
  const entry = { id: 'all', days: [1, 2, 3, 4, 5, 6, 7], start: '00:00', play: { show: 'snow' }, every_min: 0, brightness: 70 };
  const told = ({ status, error, now }) => [status, error, now];
  await post('timetable', { on: true, slot: entry });
  const first = { ...entry, brightness: 40 };
  assert.equal((await post('timetable', { slot: first, was: entry })).status, 200);
  const second = { ...entry, start: '01:00' };
  assert.deepEqual(told(await post('timetable', { slot: second, was: entry })), [409, 'changed meanwhile', first]);
  assert.deepEqual(told(await post('timetable', { remove: 'all', was: entry })), [409, 'changed meanwhile', first]);
  assert.equal((await post('timetable', { slot: first, was: entry })).status, 200, 'its answer was lost, and it is sent again');
  assert.deepEqual((await post('timetable', { remove: 'all', was: first })).timetable.slots, []);
  assert.deepEqual(told(await post('timetable', { slot: second, was: first })), [409, 'changed meanwhile', null]);
  assert.equal((await post('timetable', { remove: 'all', was: first })).status, 200);
  await stop(server);
  fs.rmSync(DATA, { recursive: true });
});

test('an effect of the lab plays before it is saved, and after a restart', { timeout: 120000 }, async () => {
  const first = await start();
  const { post } = first;
  const recipe = { name: 'Lab', mood: 'night', layers: [{ block: 'rings', size: 1.5 }] };
  await first.playing();
  const drafted = await post('show', { id: 'r-new', params: { recipe: { ...recipe, id: 'r-new' } } });
  assert.equal(drafted.show.params.recipe.layers[0].size, 1.5);
  assert.deepEqual(
    (await post('show', { id: 'r-new', params: { recipe: { layers: [{ block: 'evil' }] } } })).show.params,
    {},
    'only a good one gets in',
  );
  await post('show', { id: 'r-new', params: { recipe: { ...recipe, id: 'r-new' } } });
  const nested = '['.repeat(40000) + ']'.repeat(40000);
  for (const bad of [nested, `{"layers":${nested}}`, `{"layers":[{"block":"rings","size":${nested}}]}`]) {
    assert.ok((await post('show', `{"id":"r-new","params":{"recipe":${bad}}}`)).status <= 400);
    assert.equal((await first.state()).show.id, 'r-new', 'and the state can still be told');
  }
  await post('show', { id: 'r-new', params: { recipe: { ...recipe, id: 'r-new' } } });
  const { saved, show, recipes } = await post('recipe', { ...recipe, id: 'r-hearth' });
  // The picture goes on under an id of its own.
  assert.notEqual(saved, 'r-hearth');
  assert.equal(show.id, saved);
  assert.equal(Object.keys(show.params).length, 0);
  assert.deepEqual(recipes, [{ id: saved, ...recipe }]);
  assert.equal((await post('recipe', { ...recipe, layers: [] })).status, 400);
  assert.ok((await post('favourite', { id: saved, on: true })).favourites.includes(saved));
  await first.playing();
  assert.doesNotMatch(first.said(), /cannot play/);
  await stop(first.server);
  const again = await start('--no-players');
  const state = await again.state();
  assert.equal(state.show.id, saved);
  assert.equal(state.recipes[0].name, 'Lab');
  assert.equal(state.favourites.includes(saved), true);
  const gone = await again.post('remove', { id: saved });
  assert.equal(gone.show.id, 'r-new');
  assert.equal(gone.show.params.recipe.name, 'Lab');
  assert.deepEqual(gone.recipes, []);
  assert.equal(gone.favourites.includes(saved), false);
  await again.post('show', { id: 'candles' });
  await stop(again.server);
});

test(
  'profiles, groups, brightness and the timetable, for everybody and over a restart',
  { timeout: 120000 },
  async () => {
    const first = await start();
    const { post } = first;
    await first.playing();
    const on = await post('show', { id: 'aurora', params: { low_s: 5, what: 1, sky: [0, 0, 900] } });
    assert.deepEqual(on.show.params, { low_s: 5, sky: [0, 0, 255] }, 'only what the effect has, within its range');
    const made = await post('profile', { name: 'Quick', effect: 'aurora', params: { low_s: 5, sky: [0, 0, 255] } });
    const id = made.saved;
    assert.deepEqual(made.show, { ...on.show, id, params: {} }, 'the same picture, without starting over');
    assert.deepEqual((await post('favourite', { id, on: true })).favourites.at(-1), id);
    assert.deepEqual(
      (await post('profile', { id, name: 'Quicker' })).profiles.map(p => [p.name, p.params.low_s]),
      [['Quicker', 5]],
    );
    for (const bad of [
      { name: 'x' },
      { id: 'p-nothing', name: 'x' },
      { name: ' ', effect: 'aurora' },
      { name: 'x', effect: id },
      { name: 5, effect: 'aurora' },
    ])
      assert.equal((await post('profile', bad)).status, 400, JSON.stringify(bad));
    const group = await post('group', { name: 'Ours', shows: [id, 'snow'] });
    assert.deepEqual(group.groups.at(-1), { id: group.saved, name: 'Ours', shows: [id, 'snow'] });
    assert.equal((await post('group', { name: 'x', shows: ['nonsense'] })).status, 400);
    assert.equal((await post('lights', { brightness: 30 })).brightness, 30);
    for (const bad of [0, 101, '50', null, 7.5]) assert.equal((await post('lights', { brightness: bad })).status, 400);
    const planned = await post('timetable', {
      slots: [{ days: [1, 2, 3, 4, 5, 6, 7], start: '00:00', play: { show: id }, every_min: 0, brightness: 80 }],
    });
    assert.equal(planned.brightness, 80);
    assert.equal(planned.timetable.now, planned.timetable.slots[0].id);
    assert.equal(planned.timetable.by_hand, false);
    assert.equal((await post('timetable', { slots: [{ start: 'noon' }] })).status, 400);
    const state = await eventually('the profile is measured', async () => {
      const now = await first.state();
      return now.profiles[0].flashes !== undefined && now;
    });
    assert.equal(state.profiles[0].flashes, false);
    assert.equal((await post('show', { id: 'snow' })).timetable.by_hand, true);
    await pause(1100); // what is chosen is saved a second later
    await stop(first.server);

    const second = await start();
    const again = await second.playing();
    assert.equal(again.show.id, 'snow');
    assert.equal(again.timetable.by_hand, true);
    assert.equal(again.brightness, 80);
    assert.deepEqual(again.profiles, state.profiles);
    assert.deepEqual(again.groups, group.groups);
    await second.post('timetable', { follow: true });
    const without = await second.post('remove', { id });
    // The picture of a removed profile stays.
    assert.equal(without.status, 200);
    assert.equal(without.show.id, 'aurora');
    assert.equal(without.show.params.low_s, 5);
    assert.deepEqual(without.groups.at(-1).shows, ['snow']);
    assert.equal((await second.post('remove', { id: 'favourites' })).status, 400);
    assert.equal((await second.post('remove', { id })).status, 400);

    const never = await second.post('lights', { flashing: false });
    assert.equal(never.flashing, false);
    assert.equal((await second.post('show', { id: 'disco' })).error, 'flashing');
    assert.equal((await second.state()).show.id, 'aurora');
    // Measuring what somebody tunes takes a moment. Whoever switches the lights off meanwhile wants them off.
    const tuned = second.post('show', { id: 'aurora', params: { low_s: 4 } });
    await pause(30);
    await second.post('lights', { on: false });
    assert.equal((await tuned).status, 200);
    assert.equal((await second.state()).show.id, null);
    await second.post('lights', { on: true });
    assert.equal((await second.post('show', { id: 'scan' })).status, 200, 'measuring the tree must work');
    await stop(second.server);
  },
);

test('with --no-players it only serves the pages', { timeout: 120000 }, async () => {
  const pages = await start('--no-players');
  const state = await pages.state();
  assert.equal(state.players, false);
  assert.deepEqual(state.strings, []);
});

test('starts whatever is wrong with its files', { timeout: 120000 }, async () => {
  fs.mkdirSync(DATA, { recursive: true });
  for (const name of ['strings', 'layout', 'favourites', 'show', 'profiles', 'timetable']) {
    fs.rmSync(path.join(DATA, name + '.json.bak'), { force: true });
    fs.writeFileSync(
      path.join(DATA, name + '.json'),
      name === 'layout' ? '{"strings": [{"points": [[1, 2]]}]}' : '[null]',
    );
  }
  // Not even the damaged one can be put aside: a folder is in its place.
  fs.mkdirSync(path.join(DATA, 'strings.json.damaged'));
  const { playing, url } = await start();
  const state = await playing();
  assert.equal(state.show.id, 'blades');
  assert.equal(state.strings.length, 2);
  assert.equal(await (await fetch(url + 'api/layout')).json(), null);
});
