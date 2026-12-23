/* A home with several trees, on the whole program with made-up strings: each
 * tree goes its own way, all of them play in step when asked to, and what
 * happens to one is no matter to the others. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test, { after, before } from 'node:test';
import { flowing, forget, made } from './help/made-up-tree.js';
import { DATA, kept, start, stop } from './help/run-server.js';
import { eventually, pause } from './help/wait.js';

const lamps = [made(1), made(2), made(3)];
const [one, two, three] = lamps;
const entry = lamp => ({ name: '', driver: 'govee', address: lamp.address, id: lamp.id, leds: 200 });
const WOUND = { from: 'bottom', turns: 6, clockwise: true, stacked: false };
let home;
const get = (what, tree) => home.get(what, tree);
/** Puts strings on a tree as the page does. */
const setUp = async (tree, strings, more = {}) =>
  home.post('setup', { revision: (await get('setup', tree)).revision, strings, ...more }, tree);
const playing = tree => home.playing(tree);
const files = folder =>
  fs
    .readdirSync(folder, { recursive: true })
    .filter(f => f.endsWith('.json'))
    .sort();
const lit = lamp => lamp.frames.at(-1).rgb.some(v => v);

before(() => Promise.all(lamps.map(l => l.power())));
after(() => Promise.all(lamps.map(l => l.power(false))));

test(
  'a data folder with one tree goes on as it was, and nobody hears a word about others',
  { timeout: 120000 },
  async () => {
    const old = {
      strings: [entry(one), entry(two)],
      settings: { brightness: 60, flashing: true },
      show: { id: 'aurora', params: {}, since: new Date(Date.now() - 60000).toISOString(), last: null },
      favourites: {
        groups: [{ id: 'favourites', name: '', shows: ['aurora', 'sea'] }],
        rotate: true,
        group: 'favourites',
        suggested: true,
      },
      timetable: { on: true, slots: [], begun: null, hand: null, before: null, seen: 0, missing: false, bright: false },
    };
    fs.mkdirSync(DATA, { recursive: true });
    for (const [name, value] of Object.entries(old))
      fs.writeFileSync(path.join(DATA, name + '.json'), JSON.stringify(value, null, 2) + '\n');
    home = await start();
    const state = await home.playing();
    assert.equal(state.show.id, 'aurora');
    assert.equal(state.brightness, 60);
    assert.equal(state.rotate, true);
    assert.equal(state.group, 'favourites');
    assert.equal(state.set_up, true);
    assert.ok(state.shown_s > 55, 'it goes on where it was');
    assert.ok(!('tree' in state));
    assert.ok(!('trees' in state));
    assert.deepEqual(
      files(DATA),
      Object.keys(old)
        .map(name => name + '.json')
        .sort(),
    );
    for (const [name, value] of Object.entries(old)) assert.deepEqual(kept(name), value, name);
    assert.equal((await fetch(home.url + 'api/state?tree=2')).status, 404);
    assert.doesNotMatch(home.said(), /tree 1/);
    await home.post('rotate', { on: false });
    // Nothing that is no id may be taken for the first tree.
    for (const body of [{}, { id: null }, { id: '1' }, { id: 1 }, { id: ['1'] }, { id: '' }])
      assert.equal((await home.post('tree/remove', body)).status, 400, JSON.stringify(body));
    assert.equal((await fetch(home.url + 'api/state?tree=')).status, 404);
    assert.equal((await home.playing()).set_up, true);
  },
);

test('a second tree with a string of its own plays something else', { timeout: 120000 }, async () => {
  assert.equal((await setUp(1, [entry(one), entry(two)], { wound: WOUND })).status, 200);
  const added = await home.post('tree', { name: ' Balcony ' });
  // The answer is about the tree that was asked.
  assert.equal(added.saved, '2');
  assert.equal(added.tree, '1');
  assert.equal(added.show.id, 'aurora');
  assert.deepEqual(added.trees, [
    { id: '1', name: '', strings: 2, leds: 400, real: true, timetable: false },
    { id: '2', name: 'Balcony', strings: 0, leds: 0, real: false, timetable: false },
  ]);
  assert.equal((await get('state', 2)).set_up, false);

  assert.equal((await setUp(2, [entry(three)], { wound: WOUND })).status, 200);
  await playing(2);
  await home.post('show?tree=2', { id: 'galaxy' });
  assert.equal((await get('state')).show.id, 'aurora');
  assert.equal((await get('state', 2)).show.id, 'galaxy');
  await home.post('lights?tree=2', { brightness: 30 });
  assert.equal((await get('state')).brightness, 60);
  assert.equal((await get('state', 2)).brightness, 30);
  await home.post('lights?tree=2', { on: false });
  await eventually('the second is dark, the first is not', () => !lit(three) && lit(one) && lit(two));
  assert.equal((await get('layout', 2)).strings.length, 1);
  assert.deepEqual((await get('setup', 1)).strings.length, 2);
});

test('the same show on all trees is in step, to the frame', { timeout: 120000 }, async () => {
  // Alike, so their pictures can be compared.
  assert.equal((await setUp(1, [entry(one)], { wound: WOUND, anew: true })).status, 200);
  await home.post('lights?all', { on: true, brightness: 100 });
  await home.post('show', { id: 'candles' });
  await home.post('show?tree=2', { id: 'galaxy' });
  await playing(1);
  await pause(1000);
  const { shown_s: earlier } = await get('state');
  const answer = await home.post('show?tree=2&all', { id: 'candles', params: { count: 9 } });
  assert.equal(answer.tree, '2');
  assert.equal(answer.show.id, 'candles');
  assert.deepEqual(answer.show.params, { count: 9 });
  const [first, second] = [await get('state'), await get('state', 2)];
  // The one that played it already goes on, the other joins it.
  assert.ok(first.shown_s >= earlier);
  assert.ok(Math.abs(first.shown_s - second.shown_s) < 0.5);
  await pause(4000); // the fade is over
  const same = (a, b) => a.every((v, i) => v === b[i]);
  const inStep = () => {
    const some = one.frames.slice(-60, -15);
    return some.length && some.every(f => three.frames.some(g => Math.abs(g.at - f.at) < 100 && same(f.rgb, g.rgb)));
  };
  await eventually('the same pictures at the same time', inStep, 30000);

  const [a, b] = [home.said().length, await home.post('show?all', { id: 'candles', params: { count: 5 } })];
  // Tuning starts nothing over.
  assert.ok(b.shown_s > first.shown_s);
  assert.ok(!home.said().slice(a).includes('show candles'));
  await home.post('lights?all', { on: false });
  await eventually('all dark', () => !lit(one) && !lit(three));
  await home.post('lights?all', { on: true });
  await pause(4000);
  await eventually('in step again', inStep, 30000);
});

test("whatever is everybody's is shared, whatever is one tree's is not", { timeout: 120000 }, async () => {
  await home.post('favourite?tree=2', { id: 'snow', on: true });
  assert.ok((await get('state')).favourites.includes('snow'));
  await home.post('rotate?tree=2', { on: true });
  assert.equal((await get('state')).rotate, false);
  assert.equal((await get('state', 2)).rotate, true);
  assert.equal(kept('trees/2/tree').rotate, true);
  await home.post('show?all', { id: 'snow' });
  assert.equal((await get('state', 2)).rotate, false, 'in step means that none goes on by itself');

  const slot = { days: [1, 2, 3, 4, 5, 6, 7], start: '00:00', play: { show: 'sea' }, every_min: 0, brightness: 50 };
  await home.post('timetable', { slots: [slot] });
  assert.equal((await get('state')).show.id, 'sea');
  assert.equal((await get('state', 2)).show.id, 'snow');
  const copied = await home.post('timetable?tree=2', { on: true, copy: '1' });
  assert.equal(copied.show.id, 'sea');
  assert.equal(copied.timetable.slots[0].start, '00:00');
  assert.deepEqual(
    copied.trees.map(t => t.timetable),
    [true, true],
  );
  for (const copy of ['9', null, 1, '']) assert.equal((await home.post('timetable?tree=2', { copy })).status, 400);
  for (const tree of [1, 2]) await home.post('timetable?tree=' + tree, { slots: [] });

  // Nothing may flash: one answer for the whole home.
  await home.post('show?tree=2', { id: 'disco' });
  await home.post('lights', { flashing: false });
  const second = await get('state', 2);
  assert.equal(second.flashing, false);
  assert.notEqual(second.show.id, 'disco');
  assert.equal(second.stopped, 'disco');
  assert.equal((await home.post('show?tree=2', { id: 'disco' })).status, 403);
  await home.post('lights?tree=2', { flashing: true });
  assert.equal((await get('state')).flashing, true);
  assert.equal((await get('state', 2)).stopped, null, 'nothing is stopped any more');

  // A profile that is what both of them show is what both go on with.
  await home.post('show?all', { id: 'candles', params: { count: 7 } });
  const { saved } = await home.post('profile', { name: 'Seven', effect: 'candles', params: { count: 7 } });
  assert.equal((await get('state')).show.id, saved);
  assert.equal((await get('state', 2)).show.id, saved);
  await home.post('remove?tree=2', { id: saved });
  assert.deepEqual((await get('state')).show.params, { count: 7 });
});

test('a string hangs on one tree only, and moves when somebody says so', { timeout: 120000 }, async () => {
  assert.equal((await setUp(1, [entry(one), entry(two)])).status, 200);
  await playing(1);
  const { found } = await home.post('setup/search?tree=2', {});
  assert.deepEqual(found.map(f => [f.address, f.tree]).sort(), [
    [one.address, '1'],
    [two.address, '1'],
    [three.address, undefined],
  ]);
  const refused = await setUp(2, [entry(three), entry(two)]);
  assert.equal(refused.status, 400);
  assert.equal(refused.string, 1);
  assert.equal(refused.key, 'elsewhere');
  assert.equal(refused.tree, '1');
  assert.equal((await get('setup', 1)).strings.length, 2);
  assert.equal((await home.post('setup/blink?tree=2', entry(two))).status, 200, 'the tree it is on lets it blink');

  // On a full disk it stays where it is, with its points: a folder in the way of a file is as good as that.
  const names = ['strings', 'layout', 'trees/2/strings', 'trees/2/layout'];
  const untouched = names.map(kept);
  for (const name of names) {
    const inTheWay = path.join(DATA, name + '.json.next');
    fs.mkdirSync(inTheWay);
    assert.equal((await setUp(2, [entry(three), { ...entry(two), move: true }])).status, 507, name);
    fs.rmdirSync(inTheWay);
    assert.deepEqual(names.map(kept), untouched, name);
    const on = [await get('setup', 1), await get('setup', 2)].map(setup => setup.strings.map(s => s.address));
    assert.deepEqual(on, [[one.address, two.address], [three.address]], name);
  }

  const moved = await setUp(2, [entry(three), { ...entry(two), move: true }]);
  assert.equal(moved.status, 200);
  assert.equal(moved.strings.length, 2);
  assert.deepEqual(moved.unmeasured, [1]);
  assert.deepEqual(
    kept('strings').map(s => s.address),
    [one.address],
  );
  assert.deepEqual(
    kept('trees/2/strings').map(s => s.address),
    [three.address, two.address],
  );
  assert.ok(!('move' in kept('trees/2/strings')[1]));
  forget(lamps);
  await eventually('all three play', () => lamps.every(flowing));
  await pause(1500);
  assert.ok(
    lamps.every(l => l.streaming === 1 && flowing(l)),
    'nobody gives it back afterwards',
  );
  assert.equal((await playing(1)).strings.length, 1);
});

test('a string that dies on one tree is nothing to the other', { timeout: 120000 }, async () => {
  await two.power(false);
  await three.power(false);
  await eventually('they are given up', async () => (await get('state', 2)).strings.every(s => s.ok === false));
  forget(lamps);
  await eventually('the other plays', () => one.frames.length > 30 && flowing(one));
  assert.ok((await get('state')).strings.every(s => s.ok));
  await two.power();
  await three.power();
  forget(lamps);
  await eventually('they are back', () => lamps.every(flowing));
});

test('a damaged folder of one tree: the others play, and it can be set up again', { timeout: 120000 }, async () => {
  await stop(home.server);
  for (const name of ['strings', 'layout', 'show', 'tree', 'timetable', 'flashing'])
    for (const ending of ['.json', '.json.bak'])
      fs.writeFileSync(path.join(DATA, 'trees', '2', name + ending), '{"half');
  forget(lamps);
  home = await start();
  await eventually('the first plays', () => flowing(one));
  const second = await get('state', 2);
  assert.equal(second.set_up, false);
  assert.deepEqual(
    second.trees.map(t => t.name),
    ['', 'Balcony'],
  );
  assert.ok(fs.existsSync(path.join(DATA, 'trees', '2', 'strings.json.damaged')));
  assert.equal((await setUp(2, [entry(three)])).status, 200);
  await playing(2);

  // Something else is where its folder should be.
  await stop(home.server);
  fs.renameSync(path.join(DATA, 'trees', '2'), path.join(DATA, 'aside'));
  fs.writeFileSync(path.join(DATA, 'trees', '2'), 'no folder');
  forget(lamps);
  home = await start();
  await eventually('the first plays', () => flowing(one));
  assert.equal((await home.post('show', { id: 'sea' })).show.id, 'sea');
  await stop(home.server);
  fs.rmSync(path.join(DATA, 'trees', '2'));
  fs.renameSync(path.join(DATA, 'aside'), path.join(DATA, 'trees', '2'));
  home = await start();
  await playing(2);
});

test(
  'one that cannot be opened is named, and a string that is on two trees stays on the first',
  { timeout: 120000 },
  async () => {
    const place = name => path.join(DATA, 'trees', '2', name + '.json');
    const strings = kept('trees/2/strings');
    const [string] = (await get('layout')).strings;
    await stop(home.server);
    // Whole, but not what the program wrote.
    const slot = { id: 's-1', days: [1, 2, 3, 4, 5, 6, 7], start: '00:00', play: null, every_min: 0, brightness: 50 };
    fs.writeFileSync(place('timetable'), JSON.stringify({ on: true, slots: [slot], begun: { at: 1 } }));
    home = await start();
    assert.deepEqual(
      (await get('state')).trees.map(t => [t.id, !!t.failed]),
      [
        ['1', false],
        ['2', true],
      ],
    );
    assert.equal((await fetch(home.url + 'api/state?tree=2')).status, 404);
    assert.match(home.said(), /tree 2 cannot be used/);
    forget(lamps);
    await eventually('the first plays', () => flowing(one));

    await stop(home.server);
    fs.rmSync(place('timetable'));
    fs.writeFileSync(place('strings'), JSON.stringify([entry(one), strings[0]]));
    fs.writeFileSync(place('layout'), JSON.stringify({ strings: [string, string] }));
    home = await start();
    assert.match(home.said(), /tree 2: one of its strings is on another tree too/);
    assert.deepEqual(
      [(await get('setup', 1)).strings, (await get('setup', 2)).strings].map(list => list.map(s => s.address)),
      [[one.address], [three.address]],
    );
    assert.equal(kept('trees/2/strings').length, 1);
    assert.equal(kept('trees/2/layout').strings.length, 1);
    await playing(2);
  },
);

test('a tree that is removed gives its lights back, and its folder stays', { timeout: 120000 }, async () => {
  assert.equal((await home.post('tree', { id: '1', name: 'Living room' })).trees[0].name, 'Living room');
  assert.equal((await home.post('tree', { id: '7', name: 'x' })).status, 400);
  assert.equal((await home.post('tree/remove', { id: '1' })).status, 400, "the first one is the home's");
  const left = await home.post('tree/remove', { id: '2' });
  assert.equal(left.status, 200);
  assert.ok(!('trees' in left));
  assert.equal(three.streaming, 0);
  assert.equal((await fetch(home.url + 'api/state?tree=2')).status, 404);
  assert.equal(kept('trees/2/strings')[0].address, three.address);
  assert.equal((await home.post('tree', {})).saved, '3', 'its number is not used again');
  assert.equal((await setUp(3, [entry(three)])).status, 200, 'its string is free');
  await home.post('tree/remove', { id: '3' });
});
