/* Somebody said that nothing may flash. Whatever comes back after that, and however:
 * a show that was tuned until it flashes is not seen for a single picture. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { find } from '../server/shows/catalogue.js';
import { homeOf } from './help/home.js';

import { playOn, switchAll } from '../server/playback/play-on-trees.js';
import { openCurrentShow } from '../server/playback/current-show.js';
import { openStore } from '../server/storage/store.js';
import { treeOf } from '../tools/lib/measure.js';
import { seenOf } from '../effects/engine/catalogue/held-back.js';
import { openOwnFlashChecks } from '../shared/own-flash-checks.js';
import { atTempo, same } from '../effects/engine/catalogue/settings.js';
import { eventually, pause } from './help/wait.js';

/** On our own tree it flashes with these settings, and not with its own. */
const WILD = { id: 'blades', params: { cross_s: 1.125 } };
/** Tuned as well, but harmless. */
const TAME = { id: 'blades', params: { cross_s: 6 } };
/** It flashes after 20 seconds, when its lights fall into step, and a check looks at 15. */
const LATE = {
  id: 'fireflies_3d',
  params: {
    count: 87.4,
    seed: 305,
    rise_s: 0.171,
    fade_s: 0.444,
    bob_leds: 2.32,
    sync_every_s: 34.06,
    sync_beats: 3.416,
    sync_speed: 31.76,
  },
};
/** Harmless on our tree, but not with 50 LEDs. */
const FAST = { id: 'fireflies', params: atTempo({}, find('fireflies').effect.defaults, 2) };

/** A home that plays on nothing. `files` are there at its start. */
function homeWith(t, files = {}) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'tree-calm-'));
  const store = openStore(folder);
  for (const [name, value] of Object.entries(files)) store.write(name, value);
  const home = homeOf(store);
  t.after(async () => {
    await home.close();
    fs.rmSync(folder, { recursive: true, force: true });
  });
  const tree = home.treeOf('1');
  return {
    home,
    tree,
    seen: () => tree.state().show,
    play: ({ id, params }) => playOn(home, [tree], find(id), params, { goOn: false }),
    pattern: on => tree.scan.act('pattern', { on }),
  };
}
/** It is wanted again, but nobody sees it, and in the end something else is on. */
async function isHeldBackAndGoes({ tree, seen }, { id, params }) {
  assert.deepEqual(tree.shown().params, params, 'it came back');
  assert.deepEqual(seen().params, {}, 'but its settings are not seen');
  await eventually('something else is on', () => tree.shown().id !== id || !Object.keys(tree.shown().params).length);
  assert.deepEqual(seen().params, {});
}
const NEVER = { settings: { flashing: false } };
const since = new Date().toISOString();
const secondsAgo = seconds => new Date(Date.now() - 1000 * seconds).toISOString();

test('lights off, nothing may flash, lights on', async t => {
  const one = homeWith(t);
  await one.play(WILD);
  assert.deepEqual(one.seen().params, WILD.params);
  switchAll([one.tree], false);
  await one.home.allowFlashing(false);
  switchAll([one.tree], true);
  await isHeldBackAndGoes(one, WILD);
});

test('the pattern of the scan on, nothing may flash, the pattern off', async t => {
  const one = homeWith(t);
  await one.play(WILD);
  one.pattern(true);
  await one.home.allowFlashing(false);
  one.pattern(false);
  await isHeldBackAndGoes(one, WILD);
});

test('another map while the pattern is on: what was harmless may flash on it', async t => {
  const one = homeWith(t, NEVER);
  await one.play(FAST);
  assert.deepEqual(one.seen().params, FAST.params);
  one.pattern(true);
  await one.tree.become({ look: { fir: 'spruce' }, layout: treeOf('1x50') });
  one.pattern(false);
  await isHeldBackAndGoes(one, FAST);
});

test('a restart with it on, or while the lights were off', async t => {
  await isHeldBackAndGoes(homeWith(t, { ...NEVER, show: { ...WILD, since } }), WILD);
  const dark = homeWith(t, { ...NEVER, show: { id: null, params: {}, since, last: WILD } });
  assert.equal(dark.seen().id, null);
  switchAll([dark.tree], true);
  await isHeldBackAndGoes(dark, WILD);
});

test('a profile that nobody has checked yet', async t => {
  const profile = { id: 'p-wild', name: 'Wild', effect: WILD.id, params: WILD.params };
  const { tree, seen } = homeWith(t, {
    ...NEVER,
    profiles: [profile],
    show: { id: profile.id, params: {}, since },
  });
  assert.equal(tree.shown().id, profile.id);
  assert.equal(seen().id, WILD.id, 'its effect plays with its own settings');
  await eventually('something else is on', () => tree.shown().id !== profile.id);
});

test('one that turns out to be harmless gets its settings back', async t => {
  const { home, tree, seen } = homeWith(t, { ...NEVER, show: { ...TAME, since } });
  assert.deepEqual(seen().params, {});
  await eventually('it is as it was tuned', () => Object.keys(seen().params).length);
  assert.deepEqual(seen().params, TAME.params);
  // From now on that is known.
  switchAll([tree], false);
  switchAll([tree], true);
  assert.deepEqual(seen().params, TAME.params);
  await home.allowFlashing(true);
  assert.deepEqual(seen().params, TAME.params);
});

test('flashing is allowed again: at once everything is as it is meant', async t => {
  const { home, tree, seen } = homeWith(t, { ...NEVER, show: { ...WILD, since } });
  assert.deepEqual(seen().params, {});
  home.allowFlashing(true);
  assert.deepEqual(seen().params, WILD.params);
  assert.deepEqual(tree.shown().params, WILD.params);
});

test('on a new tree none of our own effects comes by itself before it was checked there', async t => {
  const { tree, seen, home } = homeWith(t, NEVER);
  await tree.become({ look: { fir: 'spruce' }, layout: treeOf('1x50') });
  assert.equal(find('sea').measured, false);
  assert.equal(find('disco').measured, true, 'of this one it is known anyway');
  assert.equal(find('scan').measured, true);
  assert.equal(await home.own.wouldFlash(find('glitter_wave'), {}), true);
  await eventually('the first ones are checked', () => find('blades').measured && find('rings').measured);
  assert.equal(seen().id, 'blades');
});

test('on a tree with so few LEDs that even the first show flashes, something else is on, or nothing', async t => {
  const { tree, seen, home } = homeWith(t, NEVER);
  await tree.become({ look: { fir: 'spruce' }, layout: treeOf('1x5') });
  await eventually('the first show is gone', () => tree.shown().id !== 'blades');
  await eventually('all are checked', () => !home.own.book.group('g-calm').shows.some(id => !find(id).measured));
  // And that stays so, whatever is tried.
  switchAll([tree], false);
  switchAll([tree], true);
  await eventually('it is settled', () => tree.shown().id !== 'blades');
  assert.ok(seen().id === null || !find(seen().id).flashes, seen().id);
});

test('effects to music stay, marked or not, tuned or not: they are drawn softly', async t => {
  const { home, tree, seen, play } = homeWith(t, NEVER);
  const { isMarked, flashes, measured } = find('sheets');
  assert.deepEqual({ isMarked, flashes, measured }, { isMarked: true, flashes: false, measured: true });
  await play({ id: 'sheets', params: { seed: 7 } });
  assert.deepEqual([seen().id, seen().params], ['sheets', { seed: 7 }]);
  await tree.become({ look: { fir: 'spruce' }, layout: treeOf('1x50') });
  assert.equal(seen().id, 'sheets', 'also on a tree where nothing was measured yet');
  assert.equal(await home.own.wouldFlash(find('sheets'), { seed: 8 }), false);
});

test('the players get what the page is told', () => {
  const store = { read: () => null, write() {} };
  let isAllowed = false;
  const show = openCurrentShow(store, find, { mayPlay: (one, params) => isAllowed || !Object.keys(params).length });
  show.set(WILD.id, WILD.params);
  assert.deepEqual([show.forPlayers().params, show.asSeen().params, show.isHeldBack()], [{}, {}, true]);
  assert.deepEqual(show.get().params, WILD.params);
  isAllowed = true;
  const { params } = WILD;
  assert.deepEqual([show.forPlayers().params, show.asSeen().params, show.isHeldBack()], [params, params, false]);
});

test('an own effect with another text is another one: what was known of it does not count', async () => {
  let version = 'a';
  const checks = openOwnFlashChecks({
    book: { unmeasured: () => null },
    isMeasuring: () => false,
    checkEverywhere: async () => version === 'b',
    versionOf: () => version,
  });
  const effect = { id: 'own-x', defaults: { speed: 1 } };
  const show = { id: 'own-x', effect, params: {}, flashes: false, measured: true };
  assert.equal(checks.isCalm(show, { speed: 2 }), false, 'nobody knows yet');
  assert.equal(await checks.wouldFlash(show, { speed: 2 }), false);
  assert.equal(checks.isCalm(show, { speed: 2 }), true);
  version = 'b';
  assert.equal(checks.isCalm(show, { speed: 2 }), false);
  assert.equal(await checks.wouldFlash(show, { speed: 2 }), true);
});

test('what flashes later than a check looks is off before anybody has seen it', async t => {
  const { tree, seen } = homeWith(t, { ...NEVER, show: { ...LATE, since: secondsAgo(14) } });
  await eventually('it was found harmless, and plays', () => same(seen().params, LATE.params));
  await eventually('something else is on', () => tree.shown().id !== LATE.id);
  assert.ok(tree.state().shown_s < 1, 'just now');
  assert.equal(tree.state().stopped, LATE.id, 'the page says why');
});

test('a profile that turns out to flash later is marked, and another tree lets go of it, too', async t => {
  const profile = { id: 'p-late', name: 'Late', effect: LATE.id, params: LATE.params, flashes: false };
  const show = { id: profile.id, params: {}, since: secondsAgo(14) };
  const { home } = homeWith(t, {
    ...NEVER,
    profiles: [profile],
    show,
    flashing: { tree: null, version: '1.0.0' },
  });
  assert.equal(find(profile.id).flashes, false);
  const second = home.add('Second');
  second.chooseShow().put(profile.id, {});
  await eventually('both show something else', () => home.trees().every(one => one.shown().id !== profile.id));
  assert.equal(find(profile.id).flashes, true);
});

test('it is found under the name it has by then', async t => {
  const profile = { id: 'p-late', name: 'Late', effect: LATE.id, params: LATE.params, flashes: false };
  const show = { id: profile.id, params: {}, since: secondsAgo(11) };
  const { home, tree } = homeWith(t, {
    ...NEVER,
    profiles: [profile],
    show,
    flashing: { tree: null, version: '1.0.0' },
  });
  await pause(300);
  home.own.remove(profile.id);
  assert.equal(tree.shown().id, LATE.id, 'the picture goes on');
  await eventually('something else is on', () => tree.shown().id !== LATE.id);
  assert.ok(tree.state().shown_s < 1);
});

test('nothing is looked at while flashing is allowed', async t => {
  const { home, tree, seen } = homeWith(t, { show: { ...LATE, since: secondsAgo(18) } });
  await pause(500);
  assert.deepEqual(seen().params, LATE.params);
  await home.allowFlashing(false);
  await eventually('something else is on', () => tree.shown().id !== LATE.id);
});

test('without a harmless show in its place it is dark, and only as long as nobody knows', () => {
  const isKnown = new Set();
  const rule = { find, mayPlay: ({ id }, params) => isKnown.has(id) && !Object.keys(params).length };
  const wanted = { id: 'sea', params: { wave_s: 1 } };
  assert.deepEqual(seenOf(wanted, rule), { id: null, params: {} }, 'the first show may flash, too');
  isKnown.add('blades');
  assert.equal(seenOf(wanted, rule).id, 'blades');
  isKnown.add('sea');
  assert.deepEqual(seenOf(wanted, rule), { id: 'sea', params: {} });
  assert.deepEqual(seenOf({ id: null, params: {} }, rule), { id: null, params: {} });
});

/** Checks with one own profile, and a book that notes what was measured. */
function checksOf({ checkEverywhere, versionOf, again_ms }) {
  const entry = { id: 'p-1', effect: 'own-x' };
  const measured = [];
  const checks = openOwnFlashChecks({
    book: {
      unmeasured: isLeftOut => (measured.length || isLeftOut(entry) ? null : { entry, effect: 'own-x', params: {} }),
      measured: (_, flashes) => measured.push(flashes),
    },
    isMeasuring: () => false,
    checkEverywhere,
    versionOf,
    again_ms,
  });
  return { checks, measured };
}

test('an own effect gets another text while a profile of it is checked: the answer is not for the new one', async () => {
  let version = 'calm';
  const { checks, measured } = checksOf({
    versionOf: () => version,
    async checkEverywhere() {
      const checked = version;
      await pause(1);
      version = 'wild';
      return checked === 'wild';
    },
  });
  await checks.checkAll();
  assert.deepEqual(measured, [true]);
});

test('a check that fails says nothing: it is tried again after a while, and whoever asks has it tried at once', async t => {
  let isBroken = true;
  const { checks, measured } = checksOf({
    again_ms: 50,
    async checkEverywhere() {
      if (isBroken) throw new Error('busy');
      return false;
    },
  });
  t.after(checks.close);
  const show = { id: 'own-x', effect: { id: 'own-x' }, params: {}, flashes: false, measured: true };
  await checks.checkAll();
  assert.deepEqual(measured, []);
  await assert.rejects(checks.wouldFlash(show, { speed: 2 }), /busy/);
  isBroken = false;
  assert.equal(await checks.wouldFlash(show, { speed: 2 }), false, 'the same settings');
  await eventually('it is measured', () => measured.length);
  assert.deepEqual(measured, [false]);
});
