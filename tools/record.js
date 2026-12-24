#!/usr/bin/env node
/* Records what an effect of ours draws, for the tests: after it was added, or
 * changed on purpose. Says whether it needs the mark `flashes: true`.
 *
 *   npm run record -- NAME ...      an effect or a recipe that comes with the program
 *   npm run record                  all of them, and forgets those that are gone: some minutes
 *
 * An effect with a tempo is also tried at twice its own, only to be shown here:
 * who tunes it should know.
 */
import { shows } from '../effects/engine/catalogue/catalogue.js';
import { watchFlashes } from '../effects/engine/flashing.js';
import { atTempo, tempo } from '../effects/engine/catalogue/settings.js';
import { useTree } from '../effects/engine/draw.js';
import livingRoom from '../shared/trees/living_room.js';
import { FINGERPRINTS, FLASHING, fingerprints, readRecord, recordable, writeRecord } from './lib/fingerprints.js';

const WATCHED_S = 90;

function flashesOf(effect, params) {
  let result;
  for (result of watchFlashes(effect, params, { seconds: WATCHED_S }));
  return result;
}
/** What is kept about its flashing, and a line about it for people. */
function measured(effect, prints) {
  const { most, sudden, score, at } = flashesOf(effect, {});
  const needsMark = score >= 1;
  const words = [`${most} flashes a second`, `at once ${Math.round(100 * sudden)}%`, `score ${score.toFixed(2)}`];
  if (tempo({}, effect.defaults) !== null) {
    const twice = flashesOf(effect, atTempo({}, effect.defaults, 2));
    words.push(`${twice.score.toFixed(2)} at twice its tempo`);
  }
  return {
    // Of these pictures: if it draws others one day, it has to be measured again.
    kept: { score: Number(score.toFixed(2)), at: Number(at.toFixed(1)), frames: prints.join(' ') },
    words: words.join(', '),
    // One that moves to sound may flash to a song and not to the made-up rhythm (tests/music.test.js).
    advice: needsMark === Boolean(effect.flashes) || (effect.sound && !needsMark) ? '' : adviceFor(effect.id, needsMark),
  };
}
function adviceFor(id, needsMark) {
  // Recipes are data, and theirs is a list.
  if (id.startsWith('r-')) {
    return `${needsMark ? 'belongs into' : 'must leave'} the list FLASHING in effects/recipes/index.js`;
  }
  return needsMark ? 'needs "flashes: true"' : 'must not have "flashes: true"';
}

/** The effects with these names; ends the tool with a plain word if there is none of that name. */
function effectsNamed(names) {
  const unknown = names.filter(name => !recordable.some(effect => effect.id === name));
  if (unknown.length) {
    console.error(`unknown: ${unknown.join(', ')}. An effect needs its line in effects/index.js first,`);
    console.error('a recipe its place in effects/recipes/index.js.');
    process.exit(2);
  }
  return names.length ? recordable.filter(effect => names.includes(effect.id)) : recordable;
}

const names = process.argv.slice(2);
const chosen = effectsNamed(names);
const allPrints = names.length ? readRecord(FINGERPRINTS) : {};
const allFlashing = names.length ? readRecord(FLASHING) : {};
// The patterns for measuring the tree are not for looking at, so nobody asks whether they flash.
const isShown = effect => shows().some(show => show.id === effect.id);

useTree(livingRoom);
for (const effect of chosen) {
  const prints = fingerprints(effect);
  const isNew = allPrints[effect.id]?.join() !== prints.join();
  allPrints[effect.id] = prints;
  const { kept, words, advice } = isShown(effect) ? measured(effect, prints) : {};
  if (kept) allFlashing[effect.id] = kept;
  console.log(effect.id.padEnd(20), (isNew ? 'recorded' : 'as before').padEnd(10), words ?? '');
  if (advice) {
    console.log(`  -> it ${advice}`);
    process.exitCode = 1;
  }
}
writeRecord(FINGERPRINTS, allPrints);
writeRecord(FLASHING, allFlashing);
