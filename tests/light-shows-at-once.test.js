/* Several light shows are wanted at once: one is played, another one only needs its picture for the list, and somebody
 * changes their mind. The player draws only one at a time, and a new one ends it: here with one that is told when it is
 * finished. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { after } from 'node:test';
import { openPresence } from '../server/lib/presence.js';
import { openLightShows } from '../server/light-shows/light-shows.js';
import { JUMPS_S, NEEDS_S } from '../server/light-shows/on-tree.js';
import { find } from '../server/shows/catalogue.js';
import { openMessages } from '../shared/event-messages.js';
import { treeOf } from '../tools/lib/measure.js';
import { eventually, settled } from './help/wait.js';

const HOW = { timeout: 20000 };
const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), 'light-shows-at-once-'));
after(() => fs.rmSync(ROOT, { recursive: true, force: true }));
const layout = treeOf('1x40');
const DARK = { rgb: Buffer.alloc(3 * 40 * 150).toString('base64'), leds: [40], count: 150, flashes_at: null };

/** `drawing` has the show being drawn, as { effect, finish }; `drawn` the effects of all that were begun. */
function pretendPlayer() {
  const player = { drawing: null, drawn: [] };
  player.draw = ({ scenes: [{ effect }] }) => new Promise(resolve => {
    player.drawing?.resolve({ scene: 0, problem: { message: 'another one', isInterrupted: true } });
    player.drawn.push(effect);
    player.drawing = { effect, resolve };
  });
  player.finish = () => {
    const { resolve } = player.drawing;
    player.drawing = null;
    resolve(DARK);
  };
  return player;
}
function pretendTree(id) {
  const tree = { id, layout: () => layout, over: null, wentTo: [] };
  tree.lightShow = {
    reserve(over) {
      tree.over = over;
      return true;
    },
    end() {},
    inStep: moment => moment,
    soonest: () => 0,
    begin: (pictures, { first, stands }) => tree.wentTo.push([stands ? 'begins standing' : 'begin', first]),
    goTo({ moment, first, stands, isQuick }) {
      tree.wentTo.push([(stands && (isQuick ? 'is seen' : 'stands')) || 'goes', first]);
      return moment;
    },
  };
  return tree;
}
let homes = 0;
/** A home with three shows of 5 s: their effects are their names. Only the last one has a song. */
function openHome(player, folder = path.join(ROOT, `${++homes}`), more = {}) {
  for (const id of ['candles', 'sea', 'aurora']) {
    const music = id === 'aurora' ? 'song.mp3' : null, show = { seconds: 5, music, scenes: [{ at: 0, effect: id }] };
    fs.mkdirSync(path.join(folder, 'shows', id), { recursive: true });
    fs.writeFileSync(path.join(folder, 'shows', id, 'show.json'), JSON.stringify(show));
    if (music) fs.writeFileSync(path.join(folder, 'shows', id, music), 'la la la');
  }
  const store = { pathOf: name => path.join(folder, name) };
  const home = openLightShows({ store, version: '1', plays: true, draw: player.draw, find, codeOf: () => null, mayFlash: () => true, presence: openPresence(), ...more });
  return { home, folder };
}
const drawing = (player, effect) => eventually(`${effect} is drawn`, () => player.drawing?.effect === effect);

test('whoever changes their mind gets the other show, also if the first one was just made for the list', HOW, async () => {
  const player = pretendPlayer(), { home } = openHome(player), tree = pretendTree('1'), trees = [tree];
  const strip = home.strip({ id: 'candles', tree });
  await drawing(player, 'candles');
  const first = home.play({ id: 'candles', trees });
  const isGivenUp = assert.rejects(first, { status: 409 });
  await settled();
  const second = home.play({ id: 'sea', trees });
  await drawing(player, 'sea');
  await isGivenUp;
  player.finish();
  await second;
  assert.equal(home.on(tree).id, 'sea');
  // The one for the list waited, and has its turn now.
  await drawing(player, 'candles');
  player.finish();
  assert.ok((await strip).length > 0);
  assert.deepEqual(player.drawn, ['candles', 'sea', 'candles']);
  home.close();
});

test('one that is played already is not made twice, and may be told meanwhile where to begin', HOW, async () => {
  const player = pretendPlayer(), { home } = openHome(player), tree = pretendTree('1'), trees = [tree];
  const strip = home.strip({ id: 'sea', tree });
  await drawing(player, 'sea');
  const plays = [home.play({ id: 'sea', trees })];
  // Two in the same moment have no order: each reads the show first.
  await eventually('it is known', () => toldBy(home)?.id === 'sea');
  plays.push(home.play({ id: 'sea', from_s: 2, trees }));
  await eventually('it is told', () => toldBy(home)?.from_s === 2);
  player.finish();
  await Promise.all([strip, ...plays]);
  assert.deepEqual(player.drawn, ['sea']);
  assert.deepEqual(tree.wentTo, [['begin', 60]]);
  home.close();
});

test('the state of a tree says at which second of the show it is', HOW, async () => {
  let time = 100;
  const player = pretendPlayer(), tree = pretendTree('1'), trees = [tree];
  const { home } = openHome(player, path.join(ROOT, 'where'), { clock: () => time });
  const plays = home.play({ id: 'sea', from_s: 1, trees });
  await drawing(player, 'sea');
  const is = (phase, at_s) => {
    const { at_s: where, ...rest } = home.on(tree);
    assert.deepEqual(rest, { id: 'sea', name: { en: 'sea' }, phase, seconds: 5 });
    assert.ok(Math.abs(where - at_s) < 0.02, `${phase} at ${where}, not at ${at_s}`);
  };
  is('making', 1);
  player.finish();
  await plays;
  is('playing', 1);                      // its first picture is due some seconds later
  time += NEEDS_S + 2;
  is('playing', 3);
  time += 100;
  is('playing', 5);
  await home.play({ id: 'sea', from_s: 2, trees });
  time += JUMPS_S;
  home.pause();
  time += 100;
  is('paused', 2 + JUMPS_S);             // that is when it stands still
  home.close();
});

test('a home that is closed makes nothing any more, so it is not in the way of the next one', HOW, async () => {
  const player = pretendPlayer(), { home, folder } = openHome(player), tree = pretendTree('1');
  const given = assert.rejects(home.strip({ id: 'candles', tree }), { status: 409 });
  await drawing(player, 'candles');
  home.close();
  const { home: next } = openHome(player, folder);
  const plays = next.play({ id: 'sea', trees: [tree] });
  await drawing(player, 'sea');
  await given;
  player.finish();
  await plays;
  assert.deepEqual(player.drawn, ['candles', 'sea']);
  next.close();
});

test('a home that is closed while a show is read does not begin it', HOW, async () => {
  const player = pretendPlayer(), { home } = openHome(player), trees = [pretendTree('1')];
  const ways = [home.play({ id: 'sea', trees }), home.still({ id: 'sea', at_s: 1, begins: true, trees })];
  home.close();
  await Promise.all(ways.map(way => assert.rejects(way, { status: 409, message: 'changed meanwhile' })));
  assert.deepEqual([player.drawn, trees[0].over], [[], null]);
});

test('going to another place leaves a tree alone that has gone on to something else', HOW, async () => {
  const player = pretendPlayer(), { home } = openHome(player), trees = [pretendTree('1'), pretendTree('2')];
  const plays = home.play({ id: 'sea', trees });
  await drawing(player, 'sea');
  player.finish();
  await eventually('the other one, too', () => player.drawn.length === 2 && player.drawing);
  player.finish();
  await plays;
  trees[1].over('chosen');
  await home.play({ id: 'sea', from_s: 1, trees });
  await home.still({ id: 'sea', at_s: 3, trees });
  await home.play({ id: 'sea', from_s: 3, trees });
  assert.deepEqual(trees.map(({ wentTo }) => wentTo), [[['begin', 0], ['goes', 30], ['is seen', 90], ['goes', 90]], [['begin', 0]]]);
  // Whoever is at that other tree and wants the show there begins it anew.
  await home.play({ id: 'sea', trees: [trees[1]] });
  assert.deepEqual(trees[1].wentTo.at(-1), ['begin', 0]);
  assert.equal(home.on(trees[0]), null);
  home.close();
});

/** What the pages hear of the show. */
function toldBy(home) {
  const { bytes } = [...openMessages()(new Uint8Array(home.topic.ask()))][0];
  return JSON.parse(new TextDecoder().decode(bytes)).show;
}
test('somebody looks at pictures of a show: it stands there from the first one on, and is not read again for the next', HOW, async () => {
  const player = pretendPlayer(), { home, folder } = openHome(player), tree = pretendTree('1'), trees = [tree];
  // Two pages at once: it begins only once.
  const both = [home.still({ id: 'aurora', at_s: 2, begins: true, trees }), home.still({ id: 'aurora', at_s: 3, begins: true, trees })];
  await drawing(player, 'aurora');
  player.finish();
  await Promise.all(both);
  assert.deepEqual(player.drawn, ['aurora']);
  assert.deepEqual([tree.wentTo.length, tree.wentTo[0][0]], [1, 'begins standing']);
  fs.renameSync(path.join(folder, 'shows', 'aurora'), path.join(folder, 'elsewhere'));
  await home.still({ id: 'aurora', at_s: 4, trees });
  assert.deepEqual(tree.wentTo.at(-1), ['is seen', 120]);
  assert.equal(home.on(tree).phase, 'paused');
  const { song, ...show } = toldBy(home);
  assert.deepEqual(show, {
    id: 'aurora', name: { en: 'aurora' }, seconds: 5, phase: 'paused', starts_s: null, from_s: 4, gets_song: false, trees: ['1'],
  });
  assert.match(song, /^aurora-/);
  await assert.rejects(home.still({ id: 'aurora', at_s: 5, trees }), { status: 400, message: 'at_s' });
  await assert.rejects(home.still({ id: 'nobody', at_s: 0, begins: true, trees }), { status: 404 });
  assert.equal(home.on(tree).phase, 'paused', 'nothing of that is in its way');
  home.close();
});

test('whoever only goes on with a show does not put it on again once somebody has chosen something else', HOW, async () => {
  const player = pretendPlayer(), { home, folder } = openHome(player), tree = pretendTree('1'), trees = [tree, pretendTree('2')];
  const isRefused = way => assert.rejects(way, { status: 409, message: 'changed meanwhile' });
  await isRefused(home.still({ id: 'sea', at_s: 1, trees }));
  await isRefused(home.play({ id: 'sea', from_s: 1, begins: false, trees }));
  assert.deepEqual([player.drawn, tree.over], [[], null]);

  const looks = home.still({ id: 'sea', at_s: 1, begins: true, trees: [tree] });
  await drawing(player, 'sea');
  player.finish();
  await looks;
  await home.still({ id: 'sea', at_s: 2, trees: [tree] });
  await home.play({ id: 'sea', from_s: 2, begins: false, trees: [tree] });
  // Something else is chosen while the show is just being read.
  fs.writeFileSync(path.join(folder, 'shows', 'sea', 'show.json'), JSON.stringify({ seconds: 4, scenes: [{ at: 0, effect: 'sea' }] }));
  const late = home.play({ id: 'sea', from_s: 3, begins: false, trees: [tree] });
  tree.over('chosen');
  await isRefused(late);
  await isRefused(home.still({ id: 'sea', at_s: 3, trees: [tree] }));
  assert.equal(home.on(tree), null);
  home.close();
});

test('it is played only when the devices have its song, and not at all if somebody moves on meanwhile', HOW, async () => {
  const player = pretendPlayer(), { home } = openHome(player), tree = pretendTree('1'), trees = [tree];
  const looking = home.still({ id: 'aurora', at_s: 1, begins: true, trees });
  await drawing(player, 'aurora');
  home.listeners.hear({ id: 'slow', name: 'Slow' });
  player.finish();
  await looking;
  assert.equal(home.on(tree).phase, 'paused', 'nobody waits for a song to see a picture');

  // Meanwhile it stands on the lights as before, and nobody is told that it is not on.
  const how = () => {
    const { phase, from_s, gets_song } = toldBy(home);
    assert.equal(home.on(tree).phase, phase);
    return { phase, from_s, gets_song };
  };
  const first = home.play({ id: 'aurora', from_s: 1, trees }), isOver = assert.rejects(first, { status: 409 });
  await eventually('it waits', () => how().gets_song);
  assert.deepEqual(how(), { phase: 'paused', from_s: 1, gets_song: true });
  await home.still({ id: 'aurora', at_s: 2, trees });
  await isOver;
  assert.deepEqual(how(), { phase: 'paused', from_s: 2, gets_song: false });
  const second = home.play({ id: 'aurora', from_s: 2, trees }), isOverToo = assert.rejects(second, { status: 409 });
  await eventually('it waits', () => how().gets_song);
  const third = home.play({ id: 'aurora', from_s: 3, trees });
  await isOverToo;
  home.listeners.hear({ id: 'slow', name: 'Slow', ready: toldBy(home).song });
  await third;
  assert.deepEqual(how(), { phase: 'playing', from_s: 3, gets_song: false });
  assert.deepEqual(tree.wentTo, [
    ['begins standing', 30], ['stands', 30], ['is seen', 60], ['stands', 60], ['stands', 90], ['goes', 90],
  ]);

  // They had their time now.
  home.listeners.hear({ id: 'slower', name: 'Slower' });
  home.pause();
  await home.play({ id: 'aurora', from_s: 4, trees });
  assert.equal(home.on(tree).phase, 'playing');
  home.close();
});

test('one that is on its way to being played begins at the place that somebody looks at, and plays', HOW, async () => {
  const player = pretendPlayer(), { home } = openHome(player), tree = pretendTree('1'), trees = [tree];
  const plays = [home.play({ id: 'sea', trees })];
  await drawing(player, 'sea');
  plays.push(home.still({ id: 'sea', at_s: 2, trees }));
  player.finish();
  await Promise.all(plays);
  assert.deepEqual([tree.wentTo, home.on(tree).phase], [[['begin', 60]], 'playing']);
  // The other way round, too: whoever wants to play it does not get a picture that stands.
  const looks = [home.still({ id: 'candles', at_s: 2, begins: true, trees })];
  await drawing(player, 'candles');
  looks.push(home.play({ id: 'candles', from_s: 1, trees }));
  await settled();
  player.finish();
  await Promise.all(looks);
  assert.deepEqual([tree.wentTo.at(-1), home.on(tree).phase], [['begin', 30], 'playing']);
  home.close();
});

test('one that stands at its very beginning shows its first picture after the dark, and is played from the dark on', HOW, async () => {
  const beginnings = [
    [{ opening_s: 2, scenes: [{ at: 0, effect: 'sea' }] }, 60],
    [{ scenes: [{ at: 0, melt_s: 1, effect: 'sea' }] }, 30],
    [{ scenes: [{ at: 0, effect: 'sea' }] }, 0],
  ];
  for (const [show, first] of beginnings) {
    const player = pretendPlayer(), { home, folder } = openHome(player), tree = pretendTree('1'), trees = [tree];
    fs.writeFileSync(path.join(folder, 'shows', 'sea', 'show.json'), JSON.stringify({ seconds: 5, ...show }));
    const looks = home.still({ id: 'sea', at_s: 0, begins: true, trees });
    await drawing(player, 'sea');
    player.finish();
    await looks;
    assert.equal(toldBy(home).from_s, 0, 'its place is the beginning');
    await home.still({ id: 'sea', at_s: 0.5, trees });
    await home.still({ id: 'sea', at_s: 0, trees });
    await home.play({ id: 'sea', trees });
    assert.deepEqual(tree.wentTo, [['begins standing', first], ['is seen', 15], ['is seen', first], ['goes', 0]]);
    home.close();
  }
});
