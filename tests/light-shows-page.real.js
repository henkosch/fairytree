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
/** Switches it to playing the music. */
async function playHere(page) {
  await press(page, 'Play the music here');
  await page.wait(has('Ready.'));
}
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

test('measuring from a device that plays no music: it listens, and is not asked to beep itself', HOW, () => withChrome(async openPage => {
  await othersAreGone();
  const devices = ['kitchen', 'hall'];
  for (const id of devices) await home.post('light-shows/listener', { id, name: id });
  const page = await openPanel(openPage, WIDE);
  await page.wait(has('kitchen'));
  await press(page, 'Measure delay and volume');
  await page.wait(`(async () => !!${RECEIVER}.now.home.measuring)()`);
  const { listeners, measuring: { order }, ahead_s } = await page.run(`(async () => {
    const receiver = ${RECEIVER};
    return { ...receiver.now.home, ahead_s: receiver.ahead_s() };
  })()`);
  assert.deepEqual(listeners.map(({ id }) => id), devices);
  assert.deepEqual([...new Set(order)], devices);
  assert.equal(typeof ahead_s, 'number', 'it knows what time it is on the server');
  // Until then no show can be played.
  await page.wait(`(async () => !${RECEIVER}.now.home.measuring)()`);
  noErrors(page);
}, { home: home.url, microphone: path.join(DATA, 'shows', 'evening', 'song.wav') }));

const lineOf = page => page.run("parseFloat(document.querySelector('.strip i').style.left)");
/** When a page asked for each picture, in ms, since the last time. */
const askedBy = page => page.run(`(() => {
  const all = performance.getEntriesByType('resource').filter(({ name }) => name.includes('light-shows/still')).map(one => one.startTime);
  performance.clearResourceTimings();
  return all;
})()`);
const lightShow = async () => (await home.state()).light_show;
const WIDE = { width: 420, height: 900, staysSeen: true };
/** `known`: the browser notes a request that is refused, too. */
function noErrors(page, known = null) {
  assert.deepEqual(page.errors.filter(error => !(without3D && /3D|WebGL/.test(error)) && !known?.test(error)), []);
}

test('whoever moves the line on a show that is not on has the tree show each place, but no more a second than it takes', HOW, () => withChrome(async openPage => {
  await home.post('show', { id: 'candles' });
  await home.post('lights', { fps: 10 });
  const one = await openPanel(openPage, WIDE), two = await openPanel(openPage, WIDE);
  for (const page of [one, two]) await page.wait("document.querySelector('.strip img')?.naturalWidth > 0");
  await othersAreGone();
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
  for (const page of [one, two]) noErrors(page);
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

test('a second finger, or a panel that is drawn anew, does not make the line deaf', HOW, () => withChrome(async openPage => {
  const page = await openPanel(openPage, { width: 420, height: 900, staysSeen: true, phone: true });
  await page.wait("document.querySelector('.strip img')?.naturalWidth > 0");
  await page.run("document.querySelector('.strip').scrollIntoView({ block: 'center' })");
  await pause(500);
  const { x, y, width, height } = await boxOf(page), at = share => [x + share * width, y + height / 2];
  const meanwhile = {
    'a second finger elsewhere': `for (const what of ['pointerdown', 'pointerup']) {
      document.querySelector('#toolBox h3').dispatchEvent(new PointerEvent(what, { pointerId: 99, pointerType: 'touch', bubbles: true }));
    }`,
    'drawn anew': "(row => row.replaceWith(row))(document.querySelector('.strip').parentNode.parentNode)",
    'the line is put in once more': "(strip => { const { parentNode: row } = strip; strip.remove(); row.append(strip); })(document.querySelector('.strip'))",
    'nothing else': '',
  };
  for (const [what, happens] of Object.entries(meanwhile)) {
    await page.touch('Start', ...at(0.3));
    await page.touch('Move', ...at(0.4));
    await eventually(`the line is followed: ${what}`, async () => (await lightShow())?.phase === 'paused');
    await page.run(`(() => { ${happens} })()`);
    await pause(900);
    // It leaves the picture meanwhile.
    await page.touch('Move', x + 0.6 * width, y + 150);
    await page.touch('End');
    await pause(700);
    await home.post('light-shows/stop', {});
    await eventually('it is over', async () => (await lightShow()) === null);
    await page.wait(`(async () => await ${PHASE} === 'off')()`);
  }
  noErrors(page);
}, { home: home.url }));

test('two people: what somebody else chooses while one moves the line stays on the tree', HOW, () => withChrome(async openPage => {
  await home.post('show', { id: 'candles' });
  const one = await openPanel(openPage, WIDE), two = await openPage('', WIDE);
  await one.wait("document.querySelector('.strip img')?.naturalWidth > 0");
  await two.wait("!!document.querySelector('.card[data-id=sea] .pick')");
  const box = await boxOf(one), touch = (what, share) => one.mouse(what, box.x + share * box.width, box.y + 20);
  let i = 0;
  const drag = async times => {
    for (const end = i + times; i < end; i++) {
      await touch('Moved', 0.2 + (i % 100) / 200);
      await pause(20);
    }
  };
  for (const isPlaying of [false, true]) {
    if (isPlaying) {
      await home.post('light-shows/play', { id: 'evening' });
      await one.wait(`(async () => await ${PHASE} === 'playing')()`);
    }
    await touch('Pressed', 0.2);
    await drag(40);
    assert.equal((await lightShow()).phase, 'paused');
    await two.run("document.querySelector('.card[data-id=sea] .pick').click()");
    await one.wait(`(async () => await ${PHASE} === 'off')()`);
    await drag(5);                         // the one that was on its way
    await askedBy(one);
    await drag(60);
    await touch('Released', 0.4);
    await pause(500);
    assert.deepEqual(await askedBy(one), [], 'it asks for nothing more');
    const { show, light_show } = await home.state();
    assert.deepEqual([show.id, light_show], ['sea', null]);
  }

  // Whoever begins to move it anew has it on the tree again.
  await touch('Pressed', 0.3);
  await eventually('it is there', async () => (await lightShow())?.phase === 'paused');
  await touch('Released', 0.3);
  await home.post('light-shows/stop', {});
  noErrors(one, /409 .*light-shows\/still/); // the server says that something else was chosen
  noErrors(two);
}, { home: home.url }));

test('Play on a show that somebody has looked at: it stands on the tree until the devices have the song', HOW, () => withChrome(async openPage => {
  const one = await openPanel(openPage, WIDE), two = await openPanel(openPage, WIDE);
  await one.wait("document.querySelector('.strip img')?.naturalWidth > 0");
  const box = await boxOf(one), touch = (what, share) => one.mouse(what, box.x + share * box.width, box.y + 20);
  await touch('Pressed', 0.5);
  await touch('Released', 0.5);
  await one.wait(has('Paused'));
  // This one never gets there.
  await home.post('light-shows/listener', { id: 'slow', name: 'Slow' });
  await press(one, 'Play “Evening”');
  for (const page of [one, two]) await page.wait(has('The devices are loading the song'));
  assert.equal((await lightShow()).phase, 'paused');
  // Somebody moves on meanwhile: the lights go along, and afterwards it is played from there.
  await touch('Pressed', 0.6);
  await two.wait(`(async () => Math.abs(await ${PLACE} - 0.6 * ${SECONDS}) < 0.1)()`);
  await two.wait(`!${has('The devices are loading the song')}`);
  await touch('Moved', 0.7);
  await touch('Released', 0.7);
  await two.wait(`${has('The devices are loading the song')} && (async () => Math.abs(await ${PLACE} - 0.7 * ${SECONDS}) < 0.1)()`);
  await home.post('stream/here', { who: 'slow', over: true });
  await two.wait(`(async () => await ${PHASE} === 'playing' && await ${PLACE} >= 0.7 * ${SECONDS})()`);
  await home.post('light-shows/stop', {});
  noErrors(one, /409 .*light-shows\/play/);  // the one that was given up
  noErrors(two);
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
/** The pages of the test before may still count as devices with the music. */
const othersAreGone = () => eventually('the pages of the other test are gone', async () => (await listed()) === 0, 15000);
/** Notes in a page how late its timers are, one after the other. */
const TICKS = `window.ticks = [];
  const tick = () => {
    window.ticks.push(performance.now());
    setTimeout(tick, 1000);
  };
  tick();`;

test('a page that nobody looks at stays in the list of devices, however slow its timers are', { ...HOW, timeout: 280000 }, () => withChrome(async openPage => {
  await othersAreGone();
  const page = await openPanel(openPage, { width: 420, height: 900, before: TICKS });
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
