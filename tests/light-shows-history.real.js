/* The buttons back and forward of the page, with a light show on the tree: the whole program, two made-up strings, and a
 * hidden and muted Chrome. What a step is in every case is in playback-history.test.js. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test, { after, before } from 'node:test';
import { requests } from '../server/api/schemas/light-shows.js';
import { without3D } from './help/graphics.js';
import { made } from './help/made-up-tree.js';
import { DATA, start } from './help/run-server.js';
import { eventually, pause } from './help/wait.js';
import { hasChrome, withChrome } from '../tools/lib/chrome.js';

const HOW = { timeout: 120000, skip: !hasChrome && 'there is no Chrome here' };
/** Going back to a light show needs this request. The test begins by itself as soon as there is one. */
const hasStill = 'POST /api/light-shows/still' in requests;
const HOW_STILL = { ...HOW, skip: HOW.skip || (!hasStill && 'there is no POST /api/light-shows/still yet') };
const LEDS = 100;
const lamps = [made(1), made(2)];
const folder = path.join(DATA, 'shows', 'evening');
let home;

before(async () => {
  await Promise.all(lamps.map(lamp => lamp.power()));
  fs.mkdirSync(folder, { recursive: true });
  const strings = lamps.map(({ address, id }) => ({ driver: 'govee', address, id, leds: LEDS, raw: true }));
  fs.writeFileSync(path.join(DATA, 'strings.json'), JSON.stringify(strings));
  const show = { name: { en: 'Evening', hu: 'Este' }, seconds: 60, scenes: [{ at: 0, effect: 'aurora', second: 20 }] };
  fs.writeFileSync(path.join(folder, 'show.json'), JSON.stringify(show));
  home = await start();
  await home.playing();
}, HOW);
after(() => Promise.all(lamps.map(lamp => lamp.power(false))));

const says = (id, text) => `document.getElementById('${id}')?.title === ${JSON.stringify(text)}`;
const press = (page, id) => page.run(`document.getElementById('${id}').click()`);
const plays = title => `document.getElementById('now')?.textContent === ${JSON.stringify(title)}`;
const lightShow = async () => (await home.state()).light_show;
/** A page that has seen two effects, one after the other. */
async function openPage(open) {
  await home.post('show', { id: 'candles' });
  const page = await open('', { width: 420, height: 900, staysSeen: true });
  const { candles, sea } = (await import('../shared/locales/en/effects.js')).default;
  await page.wait(plays(candles.title));
  await home.post('show', { id: 'sea' });
  await page.wait(plays(sea.title));
  return { page, candles: candles.title, sea: sea.title };
}
/** `known`: the browser notes a request that is refused, too. */
function hasNoErrors(page, known = null) {
  const others = page.errors.filter(error => !(without3D && /3D|WebGL/.test(error)) && !known?.test(error));
  assert.deepEqual(others, []);
}

test('back from a light show leads to what was on before it, and forward to the show again', HOW, () => withChrome(async open => {
  const { page, candles, sea } = await openPage(open);
  await home.post('light-shows/play', { id: 'evening' });
  await page.wait(says('back', `Back to ${sea}`));
  await home.post('light-shows/play', { id: 'evening', from_s: 30 });
  // It ends by itself.
  await home.post('light-shows/play', { id: 'evening', from_s: 59 });
  await eventually('it is over', async () => await lightShow() === null);
  await page.wait(says('next', 'Next: Evening'));
  await page.wait(says('back', `Back to ${candles}`));
  // And now somebody goes back while it is on.
  await home.post('light-shows/play', { id: 'evening' });
  await page.wait(says('back', `Back to ${sea}`));
  await press(page, 'back');
  await eventually('what was on before it is chosen', async () => await lightShow() === null);
  assert.equal((await home.state()).show.id, 'sea');
  await page.wait(says('next', 'Next: Evening'));
  hasNoErrors(page);
}, { home: home.url }));

test('a group waits under a light show, and its line does not count', HOW, () => withChrome(async open => {
  const { page } = await openPage(open);
  const { groups: [{ id: group }] } = await home.state();
  for (const id of ['candles', 'sea']) await home.post('favourite', { id, on: true, group });
  await home.post('rotate', { on: true, group });
  const left = "document.getElementById('turnsLeft').textContent";
  await page.wait(`${left} !== ''`);
  await home.post('light-shows/play', { id: 'evening' });
  await page.wait(`${left} === ''`);
  assert.equal(await page.run("document.getElementById('turning').hidden"), false);
  if (process.env.PICTURES) await page.shot(path.join(process.env.PICTURES, 'history-group.png'));
  await home.post('light-shows/stop', {});
  await page.wait(`${left} !== ''`);
  await home.post('rotate', { on: false, group });
  hasNoErrors(page);
}, { home: home.url }));

test('going back to a light show puts it on the tree where it was left, standing still', HOW_STILL, () => withChrome(async open => {
  const { page, sea } = await openPage(open);
  await home.post('light-shows/play', { id: 'evening', from_s: 20 });
  await page.wait(says('back', `Back to ${sea}`));
  await eventually('it plays', async () => (await lightShow()).at_s > 21);
  // As the state says it to the page, three seconds later at the latest.
  await pause(3500);
  const { at_s: left_s } = await lightShow();
  await press(page, 'back');
  await page.wait(says('next', 'Next: Evening'));
  await press(page, 'next');
  await eventually('it is there', async () => (await lightShow())?.phase === 'paused');
  const { at_s } = await lightShow();
  assert.ok(Math.abs(at_s - left_s) < 1.5, `at ${at_s}, left at ${left_s}`);
  await page.wait(says('back', `Back to ${sea}`));
  if (process.env.PICTURES) await page.shot(path.join(process.env.PICTURES, 'history-still.png'));
  await pause(1500);
  assert.equal((await lightShow()).at_s, at_s);

  // Its folder is gone: one stays where one is, and the button leads elsewhere.
  await press(page, 'back');
  await page.wait(says('next', 'Next: Evening'));
  fs.renameSync(folder, `${folder}-away`);
  await press(page, 'next');
  await page.wait(`!(${says('next', 'Next: Evening')})`);
  await pause(500);                      // and that is how it stays
  assert.equal(await page.run(says('next', 'Next: Evening')), false);
  assert.equal((await home.state()).show.id, 'sea');
  assert.equal(await lightShow(), null);
  fs.renameSync(`${folder}-away`, folder);
  hasNoErrors(page, /404 .*light-shows\/still/);
}, { home: home.url }));
