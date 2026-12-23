/* Somebody said that nothing may flash. Whatever comes back after that, and however:
 * a show that was tuned until it flashes is not seen for a single picture. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { find } from '../player/effects.js';
import { openHome } from '../server/home.js';
import { openOwnChecks } from '../server/flashing.js';
import { playOn, switchAll } from '../server/play-on.js';
import { openShow } from '../server/show.js';
import { openStore } from '../server/store.js';
import { treeOf } from '../tools/lib/measure.js';
import { atTempo } from '../web/shared/settings.js';
import { eventually } from './help/wait.js';

/** On our own tree it flashes with these settings, and not with its own. */
const WILD = { id: 'blades', params: { cross_s: 1.125 } };
/** Tuned as well, but harmless. */
const TAME = { id: 'blades', params: { cross_s: 6 } };
/** Harmless on our tree, but not with 50 LEDs. */
const FAST = { id: 'fireflies', params: atTempo({}, find('fireflies').effect.defaults, 2) };

/** A home that plays on nothing. `files` are there at its start. */
function homeWith(t, files = {}) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'tree-calm-'));
  const store = openStore(folder);
  for (const [name, value] of Object.entries(files)) store.write(name, value);
  const home = openHome(store, { version: '1.0.0', plays: false });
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
    pattern: on => tree.scanRequests['POST scan/pattern']({ body: { on } }),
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

test('the players get what the page is told', () => {
  const store = { read: () => null, write() {} };
  let isAllowed = false;
  const show = openShow(store, find, { mayPlay: (one, params) => isAllowed || !Object.keys(params).length });
  show.set(WILD.id, WILD.params);
  assert.deepEqual([show.forPlayers().params, show.asSeen().params, show.isHeldBack()], [{}, {}, true]);
  assert.deepEqual(show.get().params, WILD.params);
  isAllowed = true;
  const { params } = WILD;
  assert.deepEqual([show.forPlayers().params, show.asSeen().params, show.isHeldBack()], [params, params, false]);
});

test('an own effect with another text is another one: what was known of it does not count', async () => {
  let version = 'a';
  const checks = openOwnChecks({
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
