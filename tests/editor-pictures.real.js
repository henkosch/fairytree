/* Pictures from a browser on the real tree: the whole program, with two made-up
 * strings, and a page that sends pictures of one colour.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test, { after, before } from 'node:test';
import { flowing, forget, isDark, made, picture, ports } from './help/made-up-tree.js';
import { DATA, start, stop } from './help/run-server.js';
import { eventually, pause } from './help/wait.js';
import { openEditorPictures } from '../player/string/editor-pictures.js';
import { openEditorPictures as trials } from '../server/inputs/editor-pictures.js';

process.env.GOVEE_PORTS = ports.join();
const LEDS = [200, 100];
const SIZE = 3 * 300;
const lamps = [made(1), made(2)];
const RED = 3;
const BLUE = 5; // of the second LED
let home;
before(async () => {
  await Promise.all(lamps.map(l => l.power()));
  fs.mkdirSync(DATA, { recursive: true });
  fs.writeFileSync(
    path.join(DATA, 'strings.json'),
    JSON.stringify(LEDS.map((leds, i) => ({ driver: 'govee', address: lamps[i].address, id: lamps[i].id, leds }))),
  );
  fs.writeFileSync(
    path.join(DATA, 'show.json'),
    JSON.stringify({ id: null, params: {}, since: new Date().toISOString() }),
  );
  home = await start();
  await eventually('the tree is ours', () => lamps.every(isDark));
});
after(() => Promise.all(lamps.map(l => l.power(false))));

/** A page that sends pictures as ours does: `colour(n)` is [r, g, b] of picture n, on every LED. */
async function browser(colour, tree = home) {
  const begun = await tree.post('live/begin', {});
  const page = { ...begun, next: 0, ended: null, colour };
  if (begun.status !== 200) return page;
  page.send = async (from, count, { token = begun.token, type = 'application/octet-stream', bytes } = {}) => {
    const body =
      bytes ?? Uint8Array.from({ length: count * SIZE }, (_, j) => page.colour(from + Math.floor(j / SIZE))[j % 3]);
    const r = await fetch(`${tree.url}api/live/pictures?from=${from}`, {
      method: 'POST',
      headers: { 'Content-Type': type, 'Live-Token': token },
      body,
    });
    return { status: r.status, ...(await r.json()) };
  };
  const { due } = await page.send(0, 15);
  const began = performance.now();
  page.next = 15;
  page.due = () => due + (performance.now() - began) * 0.03;
  page.keepOn = async () => {
    while (!page.ended && !page.quiet) {
      const count = Math.floor(page.due() + 24) - page.next;
      if (count >= 6) {
        const { status, error, why } = await page.send(page.next, Math.min(15, count));
        page.next += Math.min(15, count);
        if (status !== 200) page.ended = why ?? error;
      }
      await pause(50);
    }
  };
  page.going = page.keepOn();
  page.stop = async () => {
    page.quiet = true;
    await page.going;
    return home.post('live/stop', { token: begun.token });
  };
  return page;
}
const steady = (lamp, at, step) => {
  const v = lamp.frames.map(f => f.rgb[at]);
  return v.every(
    (x, i) => !i || Math.abs(x - v[i - 1]) <= step + 6 * (lamp.frames[i].at - lamp.frames[i - 1].at > 60 ? 10 : 0),
  );
};
const dark = () => lamps.every(isDark);

test('a player shows the picture that is due, the last one when the next is late, and fades in and out', () => {
  const live = openEditorPictures();
  const under = [
    [10, 10, 10],
    [10, 10, 10],
  ];
  const grey = v => ({ leds: 2, rgb: Buffer.alloc(6, v).toString('base64') });
  const red = (t, fps = 60) => live.over(under, t, fps)[0][0];
  assert.equal(live.over(under, 5), under, 'nothing is worked out without a trial');
  live.add({ from: 0, ...grey(200) }, 5);
  assert.equal(red(5), 10, 'pictures nobody announced are nothing');
  live.set({ start: 10 });
  live.add({ from: 0, ...grey(100) }, 9.5);
  live.add({ from: 60, ...grey(160) }, 9.5);
  live.add({ from: 61, ...grey(220) }, 9.5);
  assert.deepEqual([red(9.9), red(10), red(10.5)].map(Math.round), [10, 10, 63]);
  assert.equal(red(12), 160);
  assert.ok(live.covers(12));
  assert.equal(red(12 + 0.4 / 30, 30), 160, 'whole pictures for lights with our pace');
  assert.equal(red(12 + 1 / 60), 190, 'between two pictures, for lights with another one');
  assert.equal(red(40), 220, 'the last one stays');
  live.add({ from: 1000, ...grey(50) }, 45);
  assert.deepEqual([red(45), red(45.5), red(46)], [220, 135, 50], 'and what comes after it does not jump');
  live.add({ from: 1200, ...grey(250) }, 49);
  live.set({ start: 10, end: 50 });
  assert.equal(red(50), 50, 'what was still waiting is not shown any more');
  assert.equal(red(50.5), 30);
  assert.equal(red(51.1), 10);
  assert.ok(!live.on);
  assert.equal(live.over([], 60).length, 0);
  live.set({ start: 62, end: 63 });
  // A player that starts again in the middle of it: nothing comes before its time, nor all at once.
  live.set({ start: 64 });
  live.add({ from: 60, ...grey(200) }, 65.5);
  assert.deepEqual([red(65.9), red(66), red(66.5), red(67)], [10, 10, 105, 200]);
  // For a moment it was covered, and goes on with the same numbers before the end was looked at.
  live.set({ start: 64, end: 67.1 }, 67);
  live.set({ start: 64 }, 67.2);
  live.add({ from: 100, ...grey(200) }, 67.3);
  assert.deepEqual([red(67.3), red(68.4)], [10, 200]);
  live.set({ start: 64, end: 68, fade_s: 15 });
  assert.equal(red(75.5), 105, 'as softly as it is told');
  live.set({ start: 64, end: 75.6, fade_s: 1 }, 75.5);
  assert.deepEqual(
    [red(75.55), red(76.1), red(76.7)],
    [105, 58, 10],
    'and faster from where it is, if somebody is waiting',
  );
  live.set({ start: 77 });
  live.add({ from: 0, leds: 0, rgb: '' }, 77);
  assert.equal(live.over(under, 78), under, 'a string without LEDs in the layout');
  // Another one: it ends before anything of it was seen.
  live.set({ start: 70 });
  live.set({ start: 70, end: 71 });
  assert.equal(live.on, false);
});

test('no older picture ever follows a newer one, whatever changes below', () => {
  for (const fps of [20, 25, 30, 60])
    for (let round = 0; round < 60; round++) {
      const live = openEditorPictures();
      const began = 100;
      let from = 0;
      let shown = 0;
      let t = began + 1;
      live.set({ start: began });
      for (let frame = 0; t < began + 7; frame++) {
        // They come in batches, and at times too late.
        if (frame % 7 === 0)
          for (; from < (t - began) * 30 + (frame % 90 < 70 ? 20 : -5); from++)
            live.add({ from, leds: 1, rgb: Buffer.alloc(3, from).toString('base64') }, t);
        const [[number]] = live.over([[0, 0, 0]], t, fps);
        assert.ok(number >= shown, `${number} after ${shown}, ${fps} a second`);
        shown = number;
        // Another show below: its next frame may be due before the one that was just made.
        t += (1 + (frame % 5 === 4 ? 2 * Math.random() - 1.5 : 0)) / fps;
      }
      assert.ok(shown > 180);
    }
});

test('a trial is over after twelve hours, and what changed below comes as softly as it was meant', async () => {
  let time = 1000;
  let shownSince = 900;
  let tell;
  const told = [];
  const show = {
    get: () => ({ id: 'rings', fade_s: 15 }),
    start: () => shownSince,
    onChange(f) {
      tell = f;
    },
  };
  const trial = trials({
    show,
    lights: { flashing: () => true },
    layout: () => ({
      strings: [
        {
          points: [
            [0, 0, 0],
            [0, 1, 1],
          ],
        },
      ],
    }),
    isPlayed: () => true,
    showPictures: pictures => told.push(pictures),
    endPictures: how => told.push(how),
    isMeasuring: () => false,
    gently() {},
    clock: () => time,
  });
  const { token } = await trial.begin();
  const send = (from, count = 1) => trial.pictures(token, from, new Uint8Array(6 * count));
  assert.ok(send(0).due < 0);
  shownSince = 950;
  tell(); // the timetable goes on below
  time += 12 * 3600 + 1;
  await pause(700);
  assert.throws(() => send(1), { status: 410, message: 'over', more: { why: 'long' } });
  assert.equal(told.at(-1).fade_s, 15);
  // Somebody switches the lights off while it still fades: it makes way, once.
  time += 5;
  trial.end('lights');
  trial.end('lights');
  assert.equal(told.length, 3);
  assert.equal(told.at(-1).fade_s, 1);
  assert.equal(Math.round(10 * told.at(-1).rest_s), 1);
  assert.equal(Math.round(10 * (trial.goneAt() - time)), 17, 'other pictures wait until then');
  time += 20;
  trial.end('chosen');
  assert.equal(told.length, 3, 'nothing is left of it');
});

test('settings are restored while a browser sends pictures: the players hear that this is over', async () => {
  const told = [];
  const trial = trials({
    show: { get: () => ({ id: 'rings', fade_s: 1 }), start: () => 900, onChange() {} },
    lights: { flashing: () => true },
    layout: () => ({ strings: [{ points: [[0, 0, 0]] }] }),
    isPlayed: () => true,
    showPictures: pictures => told.push(pictures),
    endPictures: how => told.push(how),
    isMeasuring: () => false,
    gently() {},
    clock: () => 1000,
  });
  const { token } = await trial.begin();
  trial.pictures(token, 0, new Uint8Array(3));
  assert.deepEqual([told.length, told[0].from, told[0].parts.length], [1, 0, 1]);
  trial.close();
  assert.ok(told.at(-1).rest_s >= 0 && told.at(-1).fade_s > 0, JSON.stringify(told));
});

test('the pictures are on all strings at the same moment, and go softly', async () => {
  // A ramp says which picture a frame is.
  const page = await browser(n => [0, 0, 20 + (n % 200)]);
  assert.equal(page.status, 200);
  assert.deepEqual(page.leds, LEDS);
  assert.equal(page.lead_s, 0.8);
  assert.equal((await home.state()).live, true);
  // They were switched off, so at first there is none at all.
  await eventually('they are there', () => lamps.every(l => picture(l)?.[BLUE] > 30));
  await pause(1500);
  forget(lamps);
  await pause(1000);
  const [one, other] = lamps.map(l => l.frames.map(f => ({ at: f.at, v: f.rgb[BLUE] })));
  // The step of blue is lifted a little for these lights, so a picture is about one more.
  const near = one
    .filter(f => f.v < 200)
    .map(f => {
      const o = other.reduce((a, b) => (Math.abs(b.at - f.at) < Math.abs(a.at - f.at) ? b : a));
      return Math.abs(o.v - f.v);
    });
  assert.ok(near.filter(d => d <= 2).length > 0.8 * near.length, near.join(' '));
  assert.ok(one.filter((f, i) => i && f.v >= one[i - 1].v).length > 0.9 * (one.length - 1), 'it never goes back');
  // The page is gone without a word: the last picture stays, then the tree goes back to the dark.
  page.quiet = true;
  await page.going;
  forget(lamps);
  await pause(2000);
  assert.ok(
    lamps.every(l => picture(l)[BLUE] > 15),
    'the last one stays',
  );
  await eventually('dark again', dark, 9000);
  assert.ok(
    lamps.every(l => steady(l, BLUE, 25)),
    lamps[0].frames.map(f => f.rgb[BLUE]).join(' '),
  );
  assert.equal((await home.state()).live, false);
  assert.deepEqual(await page.send(page.next, 6), { status: 410, error: 'over', why: 'silent' });
});

test('one at a time, and only whoever has the token', async () => {
  const page = await browser(() => [100, 0, 0]);
  assert.deepEqual(await home.post('live/begin', {}), { status: 409, error: 'busy' });
  assert.equal((await page.send(page.next, 6, { token: 'nonsense' })).status, 410);
  await home.post('live/stop', { token: 'nonsense' });
  assert.equal((await home.state()).live, true);
  await page.stop();
  assert.equal((await home.state()).live, false);
  // Somebody else at once: their turn comes when nothing is left of the first.
  const began = performance.now();
  const next = await browser(() => [0, 0, 100]);
  assert.equal(next.status, 200);
  assert.ok(performance.now() - began > 500);
  await next.stop();
});

test('what is no picture is refused', async () => {
  const { url, raw } = home;
  const page = await browser(() => [50, 50, 50]);
  assert.equal((await page.send(page.next, 0, { bytes: new Uint8Array(SIZE + 1) })).status, 400);
  assert.equal((await page.send(-1, 6)).status, 400);
  assert.equal((await page.send(page.next, 31)).status, 400);
  assert.equal((await page.send(page.next + 200, 6)).status, 429);
  assert.equal((await page.send(page.next, 6, { type: 'text/plain' })).status, 415);
  assert.equal((await page.send(0, 6)).status, 200, 'the same again does no harm');
  assert.equal(
    (
      await raw('POST', '/api/live/pictures?from=0', {
        'content-type': 'application/octet-stream',
        'content-length': 500000,
      })
    ).status,
    413,
  );
  for (const what of ['begin', 'pictures', 'stop'])
    assert.equal(
      (
        await fetch(`${url}api/live/${what}`, {
          method: 'POST',
          headers: { origin: 'https://example.com', 'Content-Type': 'application/json' },
          body: '{}',
        })
      ).status,
      403,
    );
  assert.equal(page.ended, null);
  await page.stop();
});

test('whoever chooses a show or switches the lights wins, the brightness holds, and the rest goes on below', async () => {
  let page = await browser(() => [200, 0, 0]);
  await eventually('red', () => picture(lamps[0])[RED] > 190);
  await home.post('lights', { brightness: 30 });
  await eventually('darker', () => picture(lamps[0])[RED] < 100);
  assert.equal(page.ended, null);
  await home.post('lights', { brightness: 100 });
  await home.post('show', { id: 'velvet' });
  await page.going;
  assert.equal(page.ended, 'chosen');
  await eventually('not red any more', () => picture(lamps[0])[RED] < 150 && flowing(lamps[0]));
  page = await browser(() => [200, 0, 0]);
  await home.post('lights', { on: false });
  await page.going;
  assert.equal(page.ended, 'lights');
  await eventually('dark', dark);
});

test('something for a moment covers the pictures, and the page hears nothing of it', async () => {
  await home.post('show', { id: 'velvet' });
  const page = await browser(() => [0, 0, 200]);
  const isBlue = () => lamps.every(lamp => picture(lamp)[BLUE] > 190 && picture(lamp)[RED] < 5);
  await eventually('blue', isBlue);
  // The second one lies over the end of the first.
  for (const seconds of [3, 1]) {
    await home.post('moment', { id: 'embers', seconds });
    assert.deepEqual([(await home.state()).show.id, (await home.state()).live], ['embers', false]);
    await eventually('not blue any more', () => lamps.every(lamp => picture(lamp)[BLUE] < 120));
    await eventually('blue again', isBlue);
    assert.deepEqual([(await home.state()).show.id, (await home.state()).live], ['velvet', true]);
  }
  assert.equal(page.ended, null);
  await page.stop();
  // Whoever begins to try something while a moment lasts wants to see it.
  await home.post('moment', { id: 'embers', seconds: 600 });
  const next = await browser(() => [0, 0, 200]);
  await eventually('blue at once', isBlue);
  assert.equal((await home.state()).moment, null);
  await next.stop();
});

test('the timetable goes on below, but its dark hours count, and so do other strings', async () => {
  const slot = play => ({
    on: true,
    slots: [{ id: 's-1', days: [1, 2, 3, 4, 5, 6, 7], start: '00:00', play, every_min: 0, brightness: 100 }],
  });
  let page = await browser(() => [200, 0, 0]);
  await home.post('timetable', slot({ show: 'rings' }));
  assert.equal((await home.state()).show.id, 'rings');
  await pause(500);
  assert.equal(page.ended, null);
  await home.post('timetable', slot(null));
  await page.going;
  assert.equal(page.ended, 'lights');
  await home.post('timetable', { on: false, slots: [] });
  page = await browser(() => [200, 0, 0]);
  const { revision, strings } = await (await fetch(home.url + 'api/setup')).json();
  assert.equal((await home.post('setup', { revision, strings: strings.map(s => ({ ...s, name: 'x' })) })).status, 200);
  await page.going;
  assert.equal(page.ended, 'setup');
  assert.equal((await home.post('scan/pattern', { on: true })).status, 200);
  assert.deepEqual(await home.post('live/begin', {}), { status: 409, error: 'measuring' });
  await home.post('scan/pattern', { on: false });
  await home.post('lights', { on: false });
});

test('every tree has its own', async () => {
  const { saved } = await home.post('tree', { name: 'Balcony' });
  const page = await browser(() => [0, 90, 0]);
  const other = await eventually('the new tree has its players', async () => {
    const begun = await home.post('live/begin', {}, saved);
    return begun.error !== 'no players' && begun;
  });
  assert.equal(other.status, 200);
  assert.equal((await home.post(`lights?tree=${saved}`, { on: false })).status, 200);
  assert.equal((await page.send(page.next, 6)).status, 200, 'the other tree is dark, this one goes on');
  await home.post('tree/remove', { id: saved });
  await page.stop();
});

test('a string without power comes back into it', async () => {
  const page = await browser(() => [0, 0, 150]);
  await eventually('blue', () => picture(lamps[1])[BLUE] > 140);
  await lamps[1].power(false);
  await pause(1000);
  await lamps[1].power();
  forget(lamps);
  await eventually('back, in the middle of it', () => lamps[1].frames.length && picture(lamps[1])[BLUE] > 140, 20000);
  assert.equal(page.ended, null);
  assert.ok(
    lamps[0].frames.every(f => f.rgb[BLUE] > 140),
    'the other never noticed',
  );
  await page.stop();
  await eventually('dark', dark);
});

test('when nothing may flash, pictures that do are not passed on', async () => {
  await home.post('lights', { flashing: false });
  const page = await browser(n => (n > 60 && n % 10 < 5 ? [255, 255, 255] : [20, 20, 20]));
  forget(lamps);
  await page.going;
  assert.equal(page.ended, 'flashing');
  await pause(500);
  // Whatever came before it was sure is less than three flashes.
  const values = lamps[0].frames.map(f => f.rgb[RED]);
  const rises = values.filter((v, i) => i && v > 128 && values[i - 1] <= 128).length;
  assert.ok(rises < 3, values.join(' '));
  // Two flashes, close together, are allowed. The end must not be the third.
  const at = n =>
    [
      [0, 4],
      [4, 10],
      [10, 14],
    ].findIndex(([a, b]) => n >= 45 + a && n < 45 + b);
  const two = await browser(n => Array(3).fill([20, 60, 20][at(n)] ?? 60));
  await eventually('both are over', () => two.due() > 62);
  forget(lamps);
  two.quiet = true;
  await two.going;
  const from = lamps[0].frames.length;
  await home.post('live/stop', { token: two.token });
  await pause(400);
  assert.ok(
    lamps[0].frames.slice(from).every(f => f.rgb[RED] > 55),
    'it waits before it fades',
  );
  await eventually('and fades', dark);
  // Forbidden in the middle of it: over at once, and nothing of what was waiting is shown.
  await home.post('lights', { flashing: true });
  const wild = await browser(n => Array(3).fill(n > 40 && n % 8 < 4 ? 250 : 20));
  await eventually('it flashes', () => wild.due() > 70);
  await home.post('lights', { flashing: false });
  forget(lamps);
  assert.equal((await home.state()).live, false);
  await pause(1500);
  const seen = lamps[0].frames.map(f => f.rgb[RED]);
  assert.ok(seen.filter((v, i) => i > 3 && v > seen[i - 1] + 40).length === 0, seen.join(' '));
  await wild.going;
  assert.equal(wild.ended, 'flashing');
  // A slow rise that comes so late that only its end is seen.
  const late = await browser(n => Array(3).fill(Math.min(255, 7 * Math.max(0, n - 15))));
  late.quiet = true;
  await late.going;
  await eventually('late', () => late.due() > 45);
  assert.deepEqual(await late.send(30, 30), { status: 403, error: 'flashing' });
  await home.post('lights', { flashing: true });
});

test('after a restart of the server the page hears that it is over', async () => {
  const page = await browser(() => [0, 0, 80]);
  page.quiet = true;
  await page.going;
  await stop(home.server);
  home = await start();
  const r = await fetch(`${home.url}api/live/pictures?from=0`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream', 'Live-Token': page.token },
    body: new Uint8Array(SIZE),
  });
  assert.equal(r.status, 410);
  assert.deepEqual(await r.json(), { error: 'over', why: 'unknown' });
  const pages = await start('--no-players');
  assert.deepEqual(await pages.post('live/begin', {}), { status: 409, error: 'no players' });
});
