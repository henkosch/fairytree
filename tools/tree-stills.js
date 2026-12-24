#!/usr/bin/env node
/* Draws the two pictures that Home Assistant gets of a tree when there is no still of a clip for it
 * (server/home-assistant/picture.js), in the same room as the clips:
 *
 *   node tools/tree-stills.js
 *
 * server/home-assistant/pictures/dark.jpg   the lights are off
 * server/home-assistant/pictures/lit.jpg    something plays that has no clip: plain warm lights
 *
 * Needs Chrome and ffmpeg (lib/chrome.js). When the tree of the clips looks different.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { FFMPEG, needHelpers, sleep, withChrome } from './lib/chrome.js';

const PICTURES = path.join(import.meta.dirname, '..', 'server', 'home-assistant', 'pictures');
/** The colour of all lights, and what is done to the picture: on a small card one would not see that there is a tree. */
const STILLS = { dark: { colour: [0, 0, 0], filter: ',colorlevels=rimax=0.5:gimax=0.48:bimax=0.38' }, lit: { colour: [110, 48, 10], filter: '' } };
/** As large as the still of a clip (server/shows/clips.js). */
const WIDTH = 360;
const HEIGHT = 480;

/** Runs in the page: all lights in one colour. */
const showColour = async colour => {
  const { placesOf } = await import('./effects/helpers.js');
  await window.view3d.ready();
  const colors = (time, settings) => placesOf(settings).map(() => colour);
  window.view3d.play({ id: 'still', defaults: {}, colors }, {}, { at: 0, blend: 0 });
};
/** Where the tree is on the page. */
const PLACE = '(({ x, y, width, height }) => [x, y, width, height].map(Math.round))(view3d.canvas.getBoundingClientRect())';

needHelpers();
fs.mkdirSync(PICTURES, { recursive: true });
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'tree-stills-'));
await withChrome(async open => {
  const page = await open('?record');
  await page.wait('!!window.recordClip');
  const [x, y, width, height] = await page.run(PLACE);
  for (const [name, { colour, filter }] of Object.entries(STILLS)) {
    await page.run(`(${showColour})(${JSON.stringify(colour)})`);
    await sleep(1500);
    const shot = path.join(work, `${name}.png`);
    await page.shot(shot);
    const cut = `crop=${width}:${height}:${x}:${y},scale=${WIDTH}:${HEIGHT}${filter},format=yuvj420p`;
    const size = ['-vf', cut, '-q:v', '4'];
    const { status, stderr } = spawnSync(FFMPEG, ['-v', 'error', '-y', '-i', shot, ...size, path.join(PICTURES, `${name}.jpg`)]);
    if (status !== 0) throw new Error(String(stderr));
    console.log(name);
  }
});
fs.rmSync(work, { recursive: true, force: true });
