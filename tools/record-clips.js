#!/usr/bin/env node
/* Records the cards' short videos of the built-in effects: opens the page in a
 * hidden Chrome and lets it film them. Needs Chrome and ffmpeg (tools/chrome.js),
 * and a graphics card that is not busy. The tree goes on undisturbed.
 *
 *   npm run clips                           all of them: about ten seconds each
 *   npm run clips -- NAME[@SECOND] ...      only these, from that second of the effect (4 if not given)
 *   npm run clips -- --missing
 */
import fs from 'node:fs';
import path from 'node:path';
import { shows } from '../web/app/catalogue.js';
import { needHelpers, withChrome } from './chrome.js';

const CLIPS = path.join(import.meta.dirname, '..', 'web', 'clips');

const args = process.argv.slice(2), ids = shows().filter(show => show.id === show.effect.id).map(show => show.id);
const jobs = args.includes('--missing') ? ids.filter(id => !fs.existsSync(path.join(CLIPS, id + '.mp4'))) : args.length ? args : ids;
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
    const [id, from] = job.split('@'), said = await page.run(`recordClip('${id}', ${parseFloat(from) || 4}, 7)`);
    console.log(id, said);
    if (said !== 'ok') process.exitCode = 1;
  }
});
