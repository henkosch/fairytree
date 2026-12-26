/* The one door of the player (player/index.js) is as docs/architecture/player-api.md says: what there is, that only
 * plain data goes through, and that nothing outside can stop it. In a pretended world, so nothing is started. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { setTimeout as really } from 'node:timers/promises';
import test, { beforeEach } from 'node:test';
import { pass, world } from './help/pretended-world.js';

const drivers = path.join(import.meta.dirname, 'help', 'pretended-drivers');
const { openPlayer } = await import('../player/index.js');

const document = fs.readFileSync(path.join(import.meta.dirname, '..', 'docs', 'architecture', 'player-api.md'), 'utf8');
/** What stands first in each line of the table below a heading. */
function namesBelow(heading) {
  const chapter = document.split(`## ${heading}`)[1].split(/^## /m)[0];
  return [...new Set([...chapter.matchAll(/^\| `(\w+)/gm)].map(([, name]) => name))].sort();
}

const lamp = (id, address) => ({ id, address, isOn: true, showsFrames: true, loses: 0 });
const entry = (id, address) => ({ name: '', driver: 'pretended', id, address, leds: 100 });
const ONE = entry('one', '192.0.2.1'), TWO = entry('two', '192.0.2.2');
const show = (id, more) => ({ id, effect: id, params: {}, start: 1000, fade_s: 1, blend_s: 0, mayFlash: true, ...more });
beforeEach(() => {
  Object.assign(world, { heard: [], players: [], users: {}, namesLost: 0, lamps: [lamp('one', ONE.address), lamp('two', TWO.address)] });
});

/** What a network could carry: nothing but numbers, texts, yes and no, lists, and objects made of these. */
function assertPlain(value, where) {
  if (value === null || ['string', 'boolean', 'undefined'].includes(typeof value) || Number.isFinite(value)) return;
  assert.ok(typeof value === 'object', `${where} is ${typeof value === 'number' ? value : `a ${typeof value}`}`);
  assert.ok([Object.prototype, Array.prototype].includes(Object.getPrototypeOf(value)), `${where} is of a class`);
  for (const [key, inside] of Object.entries(value)) assertPlain(inside, `${where}.${key}`);
}
/** Lets time pass until the answer is there. */
async function answered(promise) {
  let isThere = false;
  const answer = promise.finally(() => (isThere = true));
  answer.catch(() => {});
  while (!isThere) await pass(0.1);
  return answer;
}
/** A player that plays on these strings of tree 1, and what it has said. */
async function playing(strings = [ONE, TWO], onEvent = () => {}) {
  const events = [];
  const player = openPlayer({
    drivers,
    onEvent(event) {
      events.push(event);
      return onEvent(event);
    },
  });
  player.openTree('1', { label: '', layout: null });
  player.setShow('1', show('candles'));
  await answered(player.setStrings({ 1: strings }));
  await pass(12);
  return { player, events, of: type => events.filter(event => event.type === type) };
}
const close = (player, ...trees) => answered(Promise.all(trees.map(tree => player.closeTree(tree))));

test('whatever the document names is there, and nothing else; and only plain data goes through', async () => {
  const { player, events, of } = await playing();
  assert.deepEqual(Object.keys(player).sort(), [...namesBelow('Commands'), ...namesBelow('Requests')].sort());
  const rgb = Buffer.alloc(300).toString('base64');
  const commands = {
    openTree: ['1', { label: '', layout: null }],
    setLayout: ['1', null],
    setShow: ['1', show('storm', { mayFlash: false })],
    setBrightness: ['1', { level: 0.5, over_s: 1 }],
    setFrameRate: ['1', 20],
    setSound: ['1', null],
    showPictures: ['1', { parts: [{ rgb, eased: true }, null] }],
    endPictures: ['1', { rest_s: 0, fade_s: 1 }],
  };
  assert.deepEqual(Object.keys(commands).sort(), namesBelow('Commands'));
  for (const [name, given] of Object.entries(commands)) assert.equal(player[name](...given), undefined, `${name} has no answer`);
  const requests = {
    setStrings: [{ 1: [TWO, ONE] }],
    listDrivers: [],
    availableDrivers: [],
    checkString: [ONE],
    findOverlaps: [[ONE, TWO]],
    searchLights: [{ address: ONE.address }],
    blink: ['1', ONE],
    measuredPoints: ['1'],
    tryEffect: [{ id: 'own-x', file: 'x.js', version: '1', files: {} }, []],
    checkFlashing: ['1', { effect: 'candles', params: {}, seconds: 1 }],
    drawLightShow: [{ seconds: 1, opening_s: 0, ending_s: 0, scenes: [{ at: 0, melt_s: 0, effect: 'candles', second: 0, params: {}, sound: null }], sounds: {} }, null],
    closeTree: ['2'],
  };
  assert.deepEqual(Object.keys(requests).sort(), namesBelow('Requests'));
  for (const [name, given] of Object.entries(requests)) assertPlain(await answered(player[name](...given)), name);

  // Everything that can happen, once.
  world.lamps[0].address = '192.0.2.9';
  const [, second] = world.players;
  second.emit('message', { mistake: { id: 'own-x', version: '1', problem: { message: 'x is not defined', line: 3 } } });
  for (let i = 0; i < 2; i++) second.emit('message', { stuck: { id: 'own-x', version: '1' } });
  await pass(80);
  assert.deepEqual([...new Set(events.map(({ type }) => type))].sort(), namesBelow('Events'));
  for (const event of events) assertPlain(event, event.type);
  assert.deepEqual(of('stringFound').map(({ tree, was, address }) => [tree, was.id, address]), [['1', 'one', '192.0.2.9']]);
  assert.deepEqual(of('flashes').map(({ tree, id }) => [tree, id]), [['1', 'storm']]);
  await close(player, '1');
});

test('an effect to music stays, for it is drawn softly; another one that will flash is told of', async () => {
  const { player, of } = await playing();
  // The flash monitor rests in real time.
  async function look(isEnough) {
    for (let i = 0; i < 40 && !isEnough(); i++) {
      await really(50);
      await pass(1);
    }
  }
  player.setShow('1', show('sheets', { mayFlash: false }));
  await look(() => of('flashes').length);
  assert.deepEqual(of('flashes'), []);
  player.setShow('1', show('storm', { mayFlash: false }));
  await look(() => of('flashes').length);
  await close(player, '1');
  assert.deepEqual(of('flashes').map(({ id }) => id), ['storm']);
});

test('nothing is shared: what somebody changes afterwards, on either side, the other one never sees', async () => {
  const mine = [{ ...ONE }], { player, of } = await playing(mine);
  player.setShow('1', show('candles', { params: { count: () => 9 } }));
  assert.deepEqual(world.players[0].news.at(-1).show.params, {}, 'a function does not get through');
  const wanted = show('rings');
  player.setShow('1', wanted);
  wanted.id = mine[0].id = 'another';
  assert.equal(world.players[0].news.findLast(news => news.show).show.id, 'rings');
  const [driver] = await answered(player.listDrivers());
  driver.id = 'broken';
  assert.notEqual((await answered(player.listDrivers()))[0].id, 'broken');
  const { length } = of('strings');
  of('strings').at(-1).strings[0].ok = 'broken';
  await pass(12);
  assert.ok(of('strings').length > length);
  assert.equal(of('strings').at(-1).strings[0].ok, true);
  await close(player, '1');
});

test('whoever listens may fail in any way: the player goes on', async () => {
  for (const fails of [() => {
    throw new Error('sorry');
  }, () => Promise.reject(new Error('sorry'))]) {
    world.lamps = [lamp('one', ONE.address), lamp('two', TWO.address)];
    world.players = [];
    const { player, of } = await playing([ONE, TWO], fails);
    const { length } = of('strings');
    world.lamps[1].isOn = false;
    await pass(30);
    assert.ok(of('strings').length > length, 'it still says how they are');
    assert.deepEqual(of('strings').at(-1).strings.map(({ ok }) => ok), [true, false]);
    assert.ok(world.players.every(one => !one.isOver), 'and nobody was stopped');
    await close(player, '1');
  }
});

test('how the strings are is said when it changes, once a second at most', async () => {
  const { player, of } = await playing();
  world.players.forEach(one => Object.assign(one, { says: { ...one.says, fps: 30 } }));
  await pass(20);
  const { length } = of('strings');
  await pass(60);
  const said = of('strings').length - length;
  assert.ok(said >= 10 && said <= 60, `${said} times in a minute`);
  await close(player, '1');
});

test('a tree that is told from the beginning goes on, and its players are the same', async () => {
  const { player, events } = await playing();
  player.openTree('1', { label: '', layout: null });
  player.setShow('1', show('rings'));
  events.length = 0;
  await answered(player.setStrings({ 1: [ONE, TWO] }));
  assert.equal(events.at(-1).type, 'strings', 'whoever asks after a new start knows how they are');
  await pass(5);
  assert.equal(world.players.length, 2);
  assert.ok(world.players.every(one => !one.isOver && one.news.findLast(news => news.show).show.id === 'rings'));
  assert.deepEqual(world.heard.filter(({ what }) => what === 'lights given back'), []);
  await close(player, '1');
});

test('lights that go to another tree are let go of there first', async () => {
  const { player } = await playing();
  player.openTree('2', { label: 'tree 2, ', layout: null });
  player.setShow('2', show('rings'));
  await answered(player.setStrings({ 1: [TWO], 2: [ONE] }));
  await pass(5);
  const now = () => world.players.filter(one => !one.isOver).map(({ news }) => [
    news.findLast(({ config }) => config).config.id, news.findLast(one => one.show).show.id,
  ]).sort();
  assert.deepEqual(now(), [['one', 'rings'], ['two', 'candles']]);
  // In one step to and fro, and the tree they come from is closed.
  player.closeTree('2');
  await answered(player.setStrings({ 1: [ONE, TWO] }));
  await pass(5);
  assert.deepEqual(now(), [['one', 'candles'], ['two', 'candles']]);
  assert.deepEqual(world.heard.filter(({ what }) => what === 'two have the same lights'), []);
  await close(player, '1');
});

test('the same lights on two trees are played on the earlier one, and on the other as soon as that is closed', async () => {
  const { player, of } = await playing([ONE]);
  player.openTree('2', { label: 'tree 2, ', layout: null });
  player.setShow('2', show('rings'));
  await answered(player.setStrings({ 1: [ONE], 2: [ONE, TWO] }));
  await pass(5);
  const last = tree => of('strings').findLast(event => event.tree === tree).strings;
  assert.deepEqual(last('2').map(({ driver, detail }) => [driver, detail]), [['pretended', 'overlaps'], ['pretended', '']]);
  await close(player, '1');
  await answered(player.setStrings({ 2: [ONE, TWO] }));
  await pass(5);
  assert.deepEqual(last('2').map(({ playing: isOn }) => isOn), [true, true]);
  await close(player, '2');
});

/** How many seconds it takes until this is answered. */
async function secondsFor(promise) {
  const began = world.time;
  await answered(promise);
  return world.time - began;
}
const played = () => world.players.filter(one => !one.isOver).map(({ news }) => news.findLast(({ config }) => config)?.config.id);

test('lights whose driver does not answer hold up nobody but whoever wants them', async () => {
  const THREE = entry('three', '192.0.2.3');
  world.lamps.push(lamp('three', THREE.address));
  const { player } = await playing([ONE]);
  player.openTree('2', { label: 'tree 2, ', layout: null });
  await answered(player.setStrings({ 1: [ONE], 2: [TWO, THREE] }));
  world.lamps[1].never = true;
  await pass(7);
  const own = await secondsFor(player.setStrings({ 1: [ONE], 2: [TWO, { ...THREE, name: 'High' }] }));
  assert.ok(own < 1.5, `another name beside it: ${own} s`);
  const CALLED = [{ ...TWO, name: 'Middle' }, { ...THREE, name: 'High' }], slow = player.setStrings({ 1: [ONE], 2: CALLED });
  const took = await secondsFor(player.setStrings({ 1: [{ ...ONE, name: 'Low' }], 2: CALLED }));
  assert.ok(took < 1.5, `another name on the other tree: ${took} s`);

  // The tree is closed. That takes as long as its driver, and is nobody else's business.
  const closing = player.closeTree('2');
  const began = world.time;
  await answered(player.setStrings({ 1: [ONE, THREE] }));
  while (!played().includes('three') && world.time - began < 60) await pass(0.1);
  assert.ok(world.time - began < 4, `the third string plays on the first tree after ${world.time - began} s`);
  assert.deepEqual(world.heard.filter(({ what }) => what === 'two have the same lights'), []);
  await answered(Promise.all([closing, slow]));
  await close(player, '1');
});

test('a driver that fails when it is to let go of its lights keeps nobody waiting for ever', async () => {
  const { player } = await playing([ONE, TWO]);
  player.openTree('2', { label: 'tree 2, ', layout: null });
  world.lamps.forEach(one => Object.assign(one, { clings: true }));
  const took = await secondsFor(Promise.race([player.setStrings({ 1: [TWO], 2: [ONE] }), wait(60)]));
  assert.ok(took < 5, `${took} s`);
  await pass(3);
  assert.deepEqual(played().sort(), ['one', 'two']);
  assert.ok(await secondsFor(Promise.race([close(player, '1', '2'), wait(60)])) < 10);
});
const wait = seconds => new Promise(done => setTimeout(done, 1000 * seconds));

test('a tree whose string goes to another one is told once what it has instead', async () => {
  const { player } = await playing([ONE]);
  player.openTree('2', { label: 'tree 2, ', layout: null });
  const [first] = world.players, before = first.news.length;
  const instead = { name: '', driver: 'simulated', leds: 50 };
  await answered(player.setStrings({ 1: [instead], 2: [ONE] }));
  await pass(3);
  assert.deepEqual(first.news.slice(before).filter(({ config }) => config).map(({ config }) => config.driver), ['simulated']);
  assert.equal(first.isOver, undefined, 'and its player goes on');
  assert.deepEqual(world.heard.filter(({ what }) => /two have the same lights|given back/.test(what)), []);
  await close(player, '1', '2');
});

test('whoever tells everything from the beginning is told at once how the strings are', async () => {
  const { player, events } = await playing();
  events.length = 0;
  player.openTree('1', { label: '', layout: null });
  assert.deepEqual(events, [], 'not in the middle of the command');
  await null;
  assert.deepEqual(events.map(({ type, strings }) => [type, strings.length]), [['strings', 2]]);
  player.openTree('2', { label: 'tree 2, ', layout: null });
  const isSet = player.setStrings({ 1: [ONE], 2: [TWO] });
  for (let i = 0; i < 10; i++) await null;
  assert.equal(events.findLast(({ tree }) => tree === '2').strings.length, 1, 'also before they are in place');
  await answered(isSet);
  await close(player, '1', '2');
});
