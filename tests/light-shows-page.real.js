/* Pages as the devices that play the music of a light show, in a hidden and muted Chrome: two of them begin the song
 * together with the lights, and stay with each other. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test, { before } from 'node:test';
import { without3D } from './help/graphics.js';
import { DATA, start } from './help/run-server.js';
import { eventually, pause } from './help/wait.js';
import { hasChrome, withChrome } from '../tools/lib/chrome.js';
import { KINDS, jsonIn, openMessages } from '../shared/event-messages.js';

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
/** Opens the light shows in it, and switches it to playing the music. */
async function playHere(page) {
  await page.wait(`!!document.querySelector('#places button:nth-child(2)')`);
  await page.run(`document.querySelector('#places button:nth-child(2)').click()`);
  await page.wait(has('To one song'));
  await page.run(`[...document.querySelectorAll('#toolBox .choice')].find(one => one.textContent.includes('To one song')).click()`);
  await page.wait(has('Evening'));
  await press(page, 'Play the music here');
  await page.wait(has('Ready.'));
}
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
    await playHere(page);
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
  const most_ms = values => (1000 * Math.max(...values)).toFixed(1);
  console.log(`in 18 s the pages are ${most_ms(apart)} ms apart at most, and ${most_ms(fromLights)} ms from the lights`);
  assert.ok(Math.max(...apart) < 0.02, `apart: ${apart.map(value => value.toFixed(4))}`);
  assert.ok(Math.max(...fromLights) < 0.02, `from the lights: ${fromLights.map(value => value.toFixed(4))}`);

  // A finger on the picture of the show: the lights and the music go on from there, on all pages.
  const place = `(async () => ${RECEIVER}.position_s())()`;
  const box = await one.run(`(() => {
    const { x, y, width } = document.querySelector('.strip').getBoundingClientRect();
    return { x, y, width };
  })()`);
  const touch = (what, share) => one.mouse(what, box.x + share * box.width, box.y + 20);
  const placeBefore = await one.run(place);
  await touch('Pressed', 0.5);
  await touch('Moved', 0.1);
  assert.ok(await one.run(place) >= placeBefore, 'not before it is let go');
  await touch('Released', 0.1);
  await two.wait(`(async () => { const at = await ${place}; return at > 5.9 && at < 12; })()`);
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

/** Follows who is in the list of devices, as any page hears it: { counts, end }, `counts` being how many, each time. */
function followDevices() {
  const ending = new AbortController(), counts = [];
  (async () => {
    // The server ends an answer after a minute.
    while (!ending.signal.aborted) {
      const { body } = await fetch(`${home.url}api/stream?what=light_show`, { signal: ending.signal });
      const take = openMessages();
      for await (const piece of body) {
        for (const { kind, bytes } of take(piece)) if (kind === KINDS.lightShow) counts.push(jsonIn(bytes).listeners.length);
      }
    }
  })().catch(() => {});
  return { counts, end: () => ending.abort() };
}
/** How many there are just now. */
async function listed() {
  const answer = await fetch(`${home.url}api/stream?what=light_show&one`);
  const [, { bytes }] = openMessages()(new Uint8Array(await answer.arrayBuffer()));
  return jsonIn(bytes).listeners.length;
}
/** Notes in a page how late its timers are, one after the other. */
const TICKS = `window.ticks = [];
  const tick = () => {
    window.ticks.push(performance.now());
    setTimeout(tick, 1000);
  };
  tick();`;

test('a page that nobody looks at stays in the list of devices, however slow its timers are', { ...HOW, timeout: 280000 }, () => withChrome(async openPage => {
  await eventually('the pages of the other test are gone', async () => (await listed()) === 0, 15000);
  const page = await openPage('', { width: 420, height: 900, before: TICKS });
  await playHere(page);
  const devices = followDevices();
  const inFront = await openPage('about:blank');
  await pause(150000);
  devices.end();
  const slowest_s = await page.run('Math.max(...window.ticks.slice(1).map((at, i) => at - window.ticks[i])) / 1000');
  console.log(`its timers came up to ${slowest_s.toFixed(0)} s late; it was in the list ${devices.counts.filter(Boolean).length} times of ${devices.counts.length}`);
  assert.equal(await page.run('document.hidden'), true);
  assert.ok(slowest_s > 30, 'its timers are slow');
  assert.ok(devices.counts.length > 0 && devices.counts.every(count => count === 1), `${devices.counts}`);
  await inFront.close();
  await page.close();
  await eventually('a page that is closed leaves the list', async () => (await listed()) === 0, 15000);
}, { home: home.url, forgetsSoon: true }));
