/* Pages as the devices that play the music of a light show, in a hidden and muted Chrome: two of them begin the song
 * together with the lights, and stay with each other. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test, { before } from 'node:test';
import { without3D } from './help/graphics.js';
import { DATA, start } from './help/run-server.js';
import { pause } from './help/wait.js';
import { hasChrome, withChrome } from '../tools/lib/chrome.js';

const HOW = { timeout: 170000, skip: !hasChrome && 'there is no Chrome here' };
const SECONDS = 25;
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
  await page.run(`[...document.querySelectorAll('#toolBox button')].find(one => one.textContent.trim() === ${JSON.stringify(text)}).focus()`);
  await page.press('Enter');
}
const has = text => `document.querySelector('#toolBox')?.textContent.includes(${JSON.stringify(text)})`;
const RECEIVER = "(await import('/frontend/panels/light-shows/receiver.js')).receiverHere()";
/** When the song began there, on a clock that all pages of a computer share. */
const beginning = `(async () => {
  const at = ${RECEIVER}.beginning();
  return at === null ? null : performance.timeOrigin / 1000 + at;
})()`;

test('two pages play the song together, and with the lights', HOW, () => withChrome(async openPage => {
  const how = { width: 420, height: Number(process.env.HEIGHT ?? 900), staysSeen: true };
  const pages = [];
  for (const name of ['One', 'Two']) {
    const page = await openPage('', how);
    pages.push(page);
    await page.wait(`!!document.querySelector('#places button:nth-child(2)')`);
    await page.run(`document.querySelector('#places button:nth-child(2)').click()`);
    await page.wait(has('To one song'));
    await page.run(`[...document.querySelectorAll('#toolBox .choice')].find(one => one.textContent.includes('To one song')).click()`);
    await page.wait(has('Evening'));
    await press(page, 'Play the music here');
    await page.wait(has('Ready.'));
    await page.run(`(async () => ${RECEIVER}.call('${name}'))()`);
  }
  const [one, two] = pages;
  await one.wait(has('Two'));
  await press(one, 'Play');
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
