#!/usr/bin/env node
/* Records the cards' short videos of the built-in effects: opens the page in a
 * hidden Chrome and lets it film them. Needs Chrome and ffmpeg (tools/lib/chrome.js),
 * and a graphics card that is not busy. The tree goes on undisturbed.
 *
 *   npm run clips                           all of them: about ten seconds each
 *   npm run clips -- NAME[@SECOND] ...      only these, from that second of the effect
 *   npm run clips -- --missing
 */
import fs from 'node:fs';
import path from 'node:path';
import { shows } from '../effects/engine/catalogue/catalogue.js';
import { needHelpers, withChrome } from './lib/chrome.js';

const CLIPS = path.join(import.meta.dirname, '..', 'frontend', 'clips');

/** Where the seven seconds with the most to see begin; elsewhere from the fourth on. */
const FROM = {
  dusk: 29,
  bass_drop: 24,
  candles: 13,
  candles_3d: 13,
  candles_drafty: 15,
  fireflies: 16,
  fireflies_3d: 16,
  candy_wave: 39,
  aurora_surging: 8,
  canopy: 46,
  storm: 39,
  frost: 36,
  snow_3d: 44,
  blaze_gusty: 43,
  fairy: 45,
  glitter: 20,
  smoke_puff: 18,
  fireworks: 35,
  rings: 34,
  planes: 23,
  comets_impact: 7,
  'r-ice_disco': 47,
  // The made-up rhythm: from 13 on it builds up, and at 17.5 the drums are back.
  bass_drop_music: 14,
  swinging_planes: 16,
  equalizer_music: 18,
  disco_music: 18,
  sheets: 18,
  marbles: 18,
  ripples: 18,
  whirl: 18,
  sparks: 18,
  lanterns: 18,
};

const args = process.argv.slice(2);
const ids = shows()
  .filter(show => show.id === show.effect.id)
  .map(show => show.id);
const hasNone = id => !fs.existsSync(path.join(CLIPS, id + '.mp4'));
let jobs = args.length ? args : ids;
if (args.includes('--missing')) jobs = ids.filter(hasNone);
const unknown = jobs.map(j => j.split('@')[0]).filter(id => !ids.includes(id));
if (!jobs.length || unknown.length) {
  console.error(unknown.length ? 'unknown: ' + unknown.join(', ') : 'every effect has its clip');
  process.exit(unknown.length ? 2 : 0);
}
needHelpers();
await withChrome(async open => {
  const page = await open('?record');
  await page.wait('!!window.recordClip');
  for (const job of jobs) {
    const [id, from] = job.split('@');
    const said = await page.run(`recordClip('${id}', ${parseFloat(from) || FROM[id] || 4}, 7)`);
    console.log(id, said);
    if (said !== 'ok') process.exitCode = 1;
  }
});
