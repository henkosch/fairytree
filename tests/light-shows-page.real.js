/* Pages as the devices that play the music of a light show, in a hidden and muted Chrome: two of them begin the song
 * together with the lights, and stay with each other. And whoever moves the line on a show sees each place on the tree. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test, { before } from 'node:test';
import { without3D } from './help/graphics.js';
import { DATA, start } from './help/run-server.js';
import { eventually, pause } from './help/wait.js';
import { hasChrome, withChrome } from '../tools/lib/chrome.js';

const HOW = { timeout: 170000, skip: !hasChrome && 'there is no Chrome here' };
const SECONDS = 60;
let home;

/** A song that is a hum: 16 bits, one channel. */
function writeSong(file) {
  const rate = 16000, samples = rate * SECONDS, wav = Buffer.alloc(44 + 2 * samples);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + 2 * samples, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  for (const [value, at] of [[1, 20], [1, 22], [2, 32], [16, 34]]) wav.writeUInt16LE(value, at);
  wav.writeUInt32LE(rate, 24);
  wav.writeUInt32LE(2 * rate, 28);
  wav.write('data', 36);
  wav.writeUInt32LE(2 * samples, 40);
  for (let i = 0; i < samples; i++) wav.writeInt16LE(Math.round(3000 * Math.sin(0.1 * i)), 44 + 2 * i);
  fs.writeFileSync(file, wav);
}
before(async () => {
  const folder = path.join(DATA, 'shows', 'evening');
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(DATA, 'strings.json'), JSON.stringify([{ driver: 'simulated', address: 'one', leds: 100 }]));
  const show = {
    name: { en: 'Evening', hu: 'Este' }, music: 'song.wav', seconds: SECONDS,
    scenes: [{ at: 0, effect: 'aurora' }, { at: 9, melt_s: 2, effect: 'sea' }],
  };
  fs.writeFileSync(path.join(folder, 'show.json'), JSON.stringify(show));
  writeSong(path.join(folder, 'song.wav'));
  home = await start();
}, HOW);

/** With a real key: a browser lets a page make a sound only when somebody has pressed something. */
async function press(page, text) {
  await page.run(`[...document.querySelectorAll('#toolBox button')].find(one => (one.getAttribute('aria-label') ?? one.textContent.trim()) === ${JSON.stringify(text)}).focus()`);
  await page.press('Enter');
}
const has = text => `document.querySelector('#toolBox')?.textContent.includes(${JSON.stringify(text)})`;
const RECEIVER = "(await import('/frontend/panels/light-shows/receiver.js')).receiverHere()";
/** When the song began there, on a clock that all pages of a computer share. */
const beginning = `(async () => {
  const at = ${RECEIVER}.beginning();
  return at === null ? null : performance.timeOrigin / 1000 + at;
})()`;

const PLACE = `(async () => ${RECEIVER}.position_s())()`;
const PHASE = `(async () => ${RECEIVER}.now.home.show?.phase ?? 'off')()`;
/** Opens the panel with the light shows. */
async function openPanel(openPage, how) {
  const page = await openPage('', how);
  await page.wait(`!!document.querySelector('#places button:nth-child(2)')`);
  await page.run(`document.querySelector('#places button:nth-child(2)').click()`);
  await page.wait(has('To one song'));
  await page.run(`[...document.querySelectorAll('#toolBox .choice')].find(one => one.textContent.includes('To one song')).click()`);
  await page.wait(has('Evening'));
  return page;
}
/** The place of the picture of the show in the window. */
const boxOf = page => page.run(`(() => {
  const { x, y, width, height } = document.querySelector('.strip').getBoundingClientRect();
  return { x, y, width, height };
})()`);

test('two pages play the song together, and with the lights', HOW, () => withChrome(async openPage => {
  const how = { width: 420, height: Number(process.env.HEIGHT ?? 900), staysSeen: true };
  const pages = [];
  for (const name of ['One', 'Two']) {
    const page = await openPanel(openPage, how);
    pages.push(page);
    await press(page, 'Play the music here');
    await page.wait(has('Ready.'));
    await page.run(`(async () => ${RECEIVER}.call('${name}'))()`);
  }
  const [one, two] = pages;
  await one.wait(has('Two'));
  const strip = "document.querySelector('#toolBox .strip img')";
  await two.wait(`${strip}?.naturalWidth > 0`);
  assert.deepEqual(await two.run(`[${strip}.naturalWidth, ${strip}.naturalHeight]`), [1000, 64]);
  await press(one, 'Play “Evening”');
  for (const page of pages) await page.wait(beginning);
  await one.wait(has('Playing now'));

  const { ahead_s, show } = await one.run(`(async () => {
    const { now, ahead_s } = ${RECEIVER};
    return { ahead_s: ahead_s() - performance.timeOrigin / 1000, show: now.home.show };
  })()`);
  const lights = show.starts_s - ahead_s, apart = [], fromLights = [];
  for (let i = 0; i < 18; i++) {
    const [first, second] = await Promise.all(pages.map(page => page.run(beginning)));
    apart.push(Math.abs(first - second));
    fromLights.push(Math.abs(first - lights));
    await pause(1000);
  }
  assert.ok(Math.max(...apart) < 0.02, `apart: ${apart.map(value => value.toFixed(4))}`);
  assert.ok(Math.max(...fromLights) < 0.02, `from the lights: ${fromLights.map(value => value.toFixed(4))}`);

  // Somebody moves the line: the lights stand still wherever it is, and the music is silent. It goes on from where it is
  // let go, on all pages.
  const place = PLACE, box = await boxOf(one);
  const touch = (what, share) => one.mouse(what, box.x + share * box.width, box.y + 20);
  await touch('Pressed', 0.5);
  await two.wait(`(async () => Math.abs(await ${place} - 30) < 0.5 && await ${PHASE} === 'paused')()`);
  await touch('Moved', 0.1);
  await two.wait(`(async () => Math.abs(await ${place} - 6) < 0.5 && await ${PHASE} === 'paused')()`);
  for (const page of pages) assert.equal(await page.run(beginning), null, 'it is silent');
  await touch('Released', 0.1);
  await two.wait(`(async () => { const at = await ${place}; return at > 5.9 && at < 12 && await ${PHASE} === 'playing'; })()`);
  await pause(1500);
  const [here, there] = await Promise.all(pages.map(page => page.run(beginning)));
  const { starts_s, from_s } = await one.run(`(async () => ${RECEIVER}.now.home.show)()`);
  assert.ok(Math.abs(here - there) < 0.02, `apart: ${here - there}`);
  assert.ok(Math.abs(here - (starts_s - from_s - ahead_s)) < 0.02, 'with the lights');

  // It stands still, also at another place, and goes on from there.
  await press(two, 'Pause “Evening”');
  for (const page of pages) await page.wait(`(async () => (await ${beginning}) === null && ${RECEIVER}.now.home.show.phase === 'paused')()`);
  if (process.env.PICTURES) await one.shot(path.join(process.env.PICTURES, 'shows-paused.png'));
  const stood = await one.run(place);
  await one.run("document.querySelector('.strip input').focus()");
  await one.press('ArrowRight');
  await two.wait(`(async () => (await ${place}) > ${stood})()`);
  assert.equal(await two.run(`(async () => ${RECEIVER}.now.home.show.phase)()`), 'paused');
  await press(one, 'Play “Evening”');
  for (const page of pages) await page.wait(beginning);

  // One is set to be late from the other page: it begins so much sooner.
  await two.run(`(async () => {
    const { now } = ${RECEIVER}, other = now.home.listeners.find(({ id }) => id !== now.id);
    await fetch('api/light-shows/listeners', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ listeners: [{ id: other.id, delay_s: 0.2, volume: 0.5 }] }),
    });
  })()`);
  await one.wait(`(async () => ${RECEIVER}.now.delay_s === 0.2 && ${RECEIVER}.now.volume === 0.5)()`);
  if (process.env.PICTURES) await one.shot(path.join(process.env.PICTURES, 'shows-0.png'));
  await press(one, 'Stop');
  for (const page of pages) {
    await page.wait(`(async () => (await ${beginning}) === null)()`);
    // Without a graphics card there is no tree in 3D, and everything else works.
    assert.deepEqual(page.errors.filter(error => !(without3D && /3D|WebGL/.test(error))), []);
  }
  await press(one, 'Do not play it here any more');
  await two.wait(`(async () => ${RECEIVER}.now.home.listeners.length === 1)()`);
}, { home: home.url }));

const lineOf = page => page.run("parseFloat(document.querySelector('.strip i').style.left)");
/** When a page asked for each picture, in ms, since the last time. */
const askedBy = page => page.run(`(() => {
  const all = performance.getEntriesByType('resource').filter(({ name }) => name.includes('light-shows/still')).map(one => one.startTime);
  performance.clearResourceTimings();
  return all;
})()`);
const lightShow = async () => (await home.state()).light_show;

test('whoever moves the line on a show that is not on has the tree show each place, but no more a second than it takes', HOW, () => withChrome(async openPage => {
  await home.post('show', { id: 'candles' });
  await home.post('lights', { fps: 10 });
  const how = { width: 420, height: 900, staysSeen: true };
  const one = await openPanel(openPage, how), two = await openPanel(openPage, how);
  for (const page of [one, two]) await page.wait("document.querySelector('.strip img')?.naturalWidth > 0");
  // The pages of the test before may still count as devices with the music.
  await two.wait(`(async () => ${RECEIVER}.now.home.listeners.length === 0)()`);
  await askedBy(one);
  const box = await boxOf(one), touch = (what, share) => one.mouse(what, box.x + share * box.width, box.y + 20);
  await touch('Pressed', 0.2);
  await two.wait(`(async () => await ${PHASE} === 'paused')()`);
  await two.wait(has('Paused'));
  await two.run("document.querySelector('.light-show').isOld = true");
  await askedBy(one);
  const lines = [], began = performance.now();
  for (let i = 0; i <= 120; i++) {
    await touch('Moved', 0.2 + i / 200);
    if (i % 20 === 0) lines.push(await lineOf(two));
    await pause(20);
  }
  const seconds = (performance.now() - began) / 1000;
  await touch('Released', 0.8);
  const asked = await askedBy(one);
  assert.ok(asked.length > 5 && asked.length <= 10 * seconds + 2, `${asked.length} in ${seconds} s`);
  assert.deepEqual(lines, lines.toSorted((a, b) => a - b), 'the line of the other page goes along');
  assert.ok(new Set(lines).size > 3, String(lines));
  await two.wait(`(async () => Math.abs(await ${PLACE} - 0.8 * ${SECONDS}) < 0.1)()`);
  await pause(1000);
  for (const page of [one, two]) assert.ok(Math.abs(await lineOf(page) - 80) < 0.2);
  assert.ok(await two.run("document.querySelector('.light-show').isOld === true"), 'the other page made nothing anew');
  assert.deepEqual([(await lightShow()).phase, (await home.state()).show.id], ['paused', 'candles']);
  await one.wait(has('Paused'));
  if (process.env.PICTURES) await one.shot(path.join(process.env.PICTURES, 'shows-looked-at.png'));

  // With the keyboard, too.
  await one.run("document.querySelector('.strip input').focus()");
  await one.press('ArrowRight');
  await two.wait(`(async () => await ${PLACE} > 0.801 * ${SECONDS})()`);
  assert.equal(await one.run(PHASE), 'paused');
  await press(one, 'Stop');
  await two.wait(`(async () => await ${PHASE} === 'off')()`);
  await pause(1000);
  assert.equal(await lightShow(), null);
  await home.post('lights', { fps: 30 });
  for (const page of [one, two]) assert.deepEqual(page.errors.filter(error => !(without3D && /3D|WebGL/.test(error))), []);
}, { home: home.url }));

test('a finger that only scrolls the page leaves the tree as it is, and one that goes to the side does not', HOW, () => withChrome(async openPage => {
  const page = await openPanel(openPage, { width: 390, height: 700, phone: true });
  await page.wait("document.querySelector('.strip img')?.naturalWidth > 0");
  await page.run("document.querySelector('.strip').scrollIntoView({ block: 'center' })");
  await pause(500);
  await askedBy(page);
  const { x, y, width, height } = await boxOf(page), middle = [x + width / 2, y + height / 2];
  await page.touch('Start', ...middle);
  for (let i = 1; i <= 15; i++) {
    await page.touch('Move', middle[0] + i / 5, middle[1] - 8 * i);
    await pause(20);
  }
  await page.touch('End');
  await pause(700);
  assert.notEqual((await boxOf(page)).y, y, 'it has scrolled');
  assert.deepEqual([await askedBy(page), await lightShow(), await lineOf(page)], [[], null, 0]);

  const now = await boxOf(page), at = share => [now.x + share * now.width, now.y + now.height / 2];
  await page.touch('Start', ...at(0.5));
  await pause(300);
  assert.equal(await lightShow(), null, 'nobody knows yet what it wants');
  await page.touch('Move', ...at(0.6));
  await eventually('it is on the tree', async () => (await lightShow())?.phase === 'paused');
  await page.touch('Move', ...at(0.75));
  await page.touch('End');
  await page.wait(`(async () => Math.abs(await ${PLACE} - 0.75 * ${SECONDS}) < 0.2)()`);
  // Just touching a place is enough.
  await page.touch('Start', ...at(0.25));
  await page.touch('End');
  await page.wait(`(async () => Math.abs(await ${PLACE} - 0.25 * ${SECONDS}) < 0.2)()`);
  if (process.env.PICTURES) await page.shot(path.join(process.env.PICTURES, 'shows-finger.png'));
  await home.post('light-shows/stop', {});
}, { home: home.url }));
