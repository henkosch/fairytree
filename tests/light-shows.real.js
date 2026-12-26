/* A light show on the real tree: the whole program, two made-up strings, and devices that play the music. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import test, { after, before } from 'node:test';
import { made } from './help/made-up-tree.js';
import { DATA, start } from './help/run-server.js';
import { eventually, pause } from './help/wait.js';
import { ffmpeg } from '../server/lib/ffmpeg.js';
import { KINDS, openMessages } from '../shared/event-messages.js';

const HOW = { timeout: 120000 };
const lamps = [made(1), made(2)];
const LEDS = 200;
const PICTURE = 3 * LEDS * lamps.length;
let home;

const folder = id => path.join(DATA, 'shows', id);
function writeShow(id, show) {
  fs.mkdirSync(folder(id), { recursive: true });
  fs.writeFileSync(path.join(folder(id), 'show.json'), typeof show === 'string' ? show : JSON.stringify(show));
}
/** A second of silence as a file: 8000 samples of 8 bits. */
function writeSong(id, name) {
  const samples = 8000;
  const wav = Buffer.alloc(44 + samples, 128);
  wav.write('RIFF', 0);
  wav.writeUInt32LE(36 + samples, 4);
  wav.write('WAVEfmt ', 8);
  wav.writeUInt32LE(16, 16);
  for (const [value, at] of [[1, 20], [1, 22], [1, 32], [8, 34]]) wav.writeUInt16LE(value, at);
  wav.writeUInt32LE(samples, 24);
  wav.writeUInt32LE(samples, 28);
  wav.write('data', 36);
  wav.writeUInt32LE(samples, 40);
  fs.writeFileSync(path.join(folder(id), name), wav);
}
/** The pictures of a finished show: the bytes of each. */
function finished(id, tree = 1) {
  const all = fs.readFileSync(path.join(folder(id), 'finished', `tree-${tree}.pictures`));
  const rgb = all.subarray(all.indexOf(10) + 1);
  return Array.from({ length: rgb.length / PICTURE }, (_, k) => rgb.subarray(k * PICTURE, (k + 1) * PICTURE));
}
const TWO_SCENES = {
  name: { en: 'Two scenes', hu: 'Két jelenet' },
  seconds: 5,
  opening_s: 0.5,
  scenes: [
    { at: 0, effect: 'aurora', second: 20 },
    { at: 2, melt_s: 1, effect: 'rings', second: 7 },
  ],
};

before(async () => {
  await Promise.all(lamps.map(lamp => lamp.power()));
  fs.mkdirSync(DATA, { recursive: true });
  const strings = lamps.map(({ address, id }) => ({ driver: 'govee', address, id, leds: LEDS, raw: true }));
  fs.writeFileSync(path.join(DATA, 'strings.json'), JSON.stringify(strings));
  fs.writeFileSync(path.join(DATA, 'settings.json'), JSON.stringify({ brightness: 100 }));
  writeShow('two-scenes', TWO_SCENES);
  writeShow('with-mistake', { seconds: 5, scenes: [{ at: 0, effect: 'no_such' }] });
  writeShow('with-song', { ...TWO_SCENES, music: 'song.wav' });
  writeSong('with-song', 'song.wav');
  home = await start();
  await home.playing();
}, HOW);
after(() => Promise.all(lamps.map(lamp => lamp.power(false))));

const lightShow = async () => (await home.state()).light_show;
const isOver = async () => (await lightShow()) === null;

test('the list has all of them, and says what is wrong with one', HOW, async () => {
  const { shows } = await home.get('light-shows');
  assert.deepEqual(shows, [
    { id: 'two-scenes', name: TWO_SCENES.name, seconds: 5, music: false, mistake: null },
    {
      id: 'with-mistake', name: { en: 'with-mistake' }, seconds: null, music: false,
      mistake: { place: 'scenes[0].effect', what: 'there is no effect "no_such"' },
    },
    { id: 'with-song', name: TWO_SCENES.name, seconds: 5, music: true, mistake: null },
  ]);
  assert.equal((await home.post('light-shows/play', { id: 'with-mistake' })).place, 'scenes[0].effect');
  assert.equal((await home.post('light-shows/play', { id: 'nothing' })).status, 404);
  assert.equal((await home.post('light-shows/play', { id: '..' })).status, 404);
  assert.equal(await lightShow(), null);
});

test('the lights get picture for picture what is in the file, both strings the same one, and then what was on', HOW, async () => {
  const { show: wasOn } = await home.state();
  for (const lamp of lamps) lamp.frames.length = 0;
  const { status, light_show } = await home.post('light-shows/play', { id: 'two-scenes' });
  assert.deepEqual([status, light_show], [200, { id: 'two-scenes', name: TWO_SCENES.name, phase: 'playing', seconds: 5, at_s: 0 }]);
  await eventually('it is over', isOver);
  await pause(1500);

  const pictures = finished('two-scenes');
  assert.equal(pictures.length, 150);
  const numbers = lamps.map((lamp, i) => {
    const byBytes = new Map();
    pictures.forEach((picture, number) => {
      byBytes.set(Buffer.from(picture.subarray(3 * LEDS * i, 3 * LEDS * (i + 1))).toString('hex'), number);
    });
    return lamp.frames
      .map(({ at, rgb }) => ({ at, number: byBytes.get(Buffer.from(rgb).toString('hex')) ?? null }))
      .filter(({ number }) => number > 0);
  });
  for (const seen of numbers) {
    const different = [...new Set(seen.map(({ number }) => number))];
    // A busy computer may miss a few, but never shows one out of order, or one that is not in the file.
    assert.ok(different.length > 140, `${different.length} of 150`);
    assert.deepEqual(different, different.toSorted((a, b) => a - b));
  }
  const [one, two] = numbers;
  const apart = one.map(({ at, number }) => {
    const same = two.find(other => other.number === number);
    return same ? Math.abs(same.at - at) : 0;
  });
  assert.ok(apart.toSorted((a, b) => a - b)[Math.floor(0.9 * apart.length)] < 40, 'the strings are in step');
  assert.deepEqual((await home.state()).show, wasOn);
});

test('whatever somebody chooses ends it, and so does stopping', HOW, async () => {
  await home.post('light-shows/play', { id: 'two-scenes' });
  assert.equal((await home.post('show', { id: 'candles' })).light_show, null);
  assert.equal((await home.state()).show.id, 'candles');
  await home.post('light-shows/play', { id: 'two-scenes' });
  assert.equal((await home.post('light-shows/stop', {})).light_show, null);
  assert.equal((await home.state()).show.id, 'candles');
  // Chosen while it is still being made ready: then it does not begin at all.
  await home.post('light-shows/listener', { id: 'slow', name: 'Slow' });
  const playing = home.post('light-shows/play', { id: 'with-song' });
  await eventually('it waits for the song', async () => (await lightShow())?.phase === 'loading');
  await home.post('show', { id: 'sea' });
  assert.deepEqual(await playing, { status: 409, error: 'changed meanwhile' });
  await home.post('stream/here', { who: 'slow', over: true });
});

/** The numbers of the pictures of the show that a string has shown since then, one after the other. */
function seenBy(lamp, id, i = 0) {
  const byBytes = new Map(finished(id).map((picture, number) =>
    [Buffer.from(picture.subarray(3 * LEDS * i, 3 * LEDS * (i + 1))).toString('hex'), number]));
  return lamp.frames.map(({ rgb }) => byBytes.get(Buffer.from(rgb).toString('hex')) ?? null);
}
test('it stands still, and goes on from another place, on both strings', HOW, async () => {
  writeShow('long', { seconds: 30, scenes: [{ at: 0, effect: 'aurora', second: 20 }] });
  await home.post('light-shows/pause', {});
  assert.equal(await lightShow(), null, 'without one nothing happens');
  await home.post('light-shows/play', { id: 'long' });
  await pause(4500);
  assert.equal((await home.post('light-shows/pause', {})).light_show.phase, 'paused');
  await pause(1500);
  for (const lamp of lamps) lamp.frames.length = 0;
  await pause(1500);
  const [stands] = seenBy(lamps[0], 'long').slice(-1);
  assert.ok(stands > 5 && stands < 200, `at ${stands}`);
  for (const [i, lamp] of lamps.entries()) assert.deepEqual([...new Set(seenBy(lamp, 'long', i))], [stands]);

  await home.post('light-shows/still', { id: 'long', at_s: 20 });
  await pause(1500);
  assert.equal(seenBy(lamps[0], 'long').at(-1), 600);
  const { light_show } = await home.post('light-shows/play', { id: 'long', from_s: 10 });
  assert.equal(light_show.phase, 'playing');
  await pause(1500);
  for (const [i, lamp] of lamps.entries()) {
    const now = seenBy(lamp, 'long', i).at(-1);
    assert.ok(now > 315 && now < 350, `string ${i}: ${now}`);
  }
  // Near its end it is over soon, and what was on is seen again.
  await home.post('light-shows/play', { id: 'long', from_s: 29 });
  await eventually('it is over', isOver);
});

test('somebody moves through a show that is not on: the lights follow, it stands there, and what was on comes back', HOW, async () => {
  await home.post('show', { id: 'candles' });
  await pause(1500);
  for (const lamp of lamps) lamp.frames.length = 0;
  const began = performance.now();
  assert.deepEqual(await home.post('light-shows/still', { id: 'long', at_s: 5, begins: true }), { status: 200, ok: true });
  assert.equal((await lightShow()).phase, 'paused');
  assert.equal((await home.state()).show.id, 'candles', 'it goes on below');
  await eventually('the picture is there', () => lamps.every((lamp, i) => seenBy(lamp, 'long', i).at(-1) === 150));
  assert.ok(performance.now() - began < 3000, `after ${performance.now() - began} ms`);
  // From second 5 to second 15, 30 places a second.
  for (const lamp of lamps) lamp.frames.length = 0;
  for (let i = 1; i <= 60; i++) {
    assert.equal((await home.post('light-shows/still', { id: 'long', at_s: 5 + i / 6 })).status, 200);
    await pause(33);
  }
  await pause(700);
  for (const [i, lamp] of lamps.entries()) {
    const different = new Set(lamp.frames.map(({ rgb }) => Buffer.from(rgb).toString('hex'))).size;
    assert.ok(different > 40, `string ${i} has shown ${different}`);
    assert.equal(seenBy(lamp, 'long', i).at(-1), 450);
  }
  // What somebody chooses ends it.
  assert.equal((await home.post('show', { id: 'sea' })).light_show, null);
});

const NEEDS_FFMPEG = { ...HOW, skip: !!spawnSync(ffmpeg(), ['-version']).error && 'there is no ffmpeg here (FFMPEG names its place)' };
test('a film is seen on the lights, and another one once the file is another one', NEEDS_FFMPEG, async () => {
  const mistakeOf = async () => (await home.get('light-shows')).shows.find(({ id }) => id === 'film').mistake;
  const writeFilm = colour => {
    const { status } = spawnSync(ffmpeg(), [
      '-v', 'error', '-y', '-f', 'lavfi', '-i', `color=${colour}:size=64x96:rate=30:duration=1,format=gbrp`,
      '-c:v', 'ffv1', path.join(folder('film'), 'one colour.mkv'),
    ]);
    assert.equal(status, 0);
  };
  /** Both strings show it, in every LED. */
  const isSeen = (...rgb) => eventually(`${rgb}`, () => lamps.every(({ frames }) => {
    const last = Buffer.from(frames.at(-1)?.rgb ?? []);
    return last.length && last.every((value, i) => value === rgb[i % 3]);
  }));
  writeShow('film', { seconds: 20, scenes: [{ at: 0, film: 'one colour.mkv' }] });
  assert.equal((await mistakeOf()).place, 'scenes[0].film');
  writeFilm('0x5a0a14');
  assert.equal(await mistakeOf(), null);
  await home.post('light-shows/play', { id: 'film' });
  await isSeen(90, 10, 20);
  writeFilm('0x0a5a14');
  await home.post('light-shows/play', { id: 'film', from_s: 5 });
  await isSeen(10, 90, 20);
  await home.post('light-shows/stop', {});
  fs.writeFileSync(path.join(folder('film'), 'one colour.mkv'), 'no film');
  const { status, place } = await home.post('light-shows/play', { id: 'film' });
  assert.deepEqual([status, place], [422, 'scenes[0].film']);
});

test('a group that takes turns stands still below it, and the timetable goes on', HOW, async () => {
  const { groups: [{ id: group }] } = await home.state();
  await home.post('favourite', { id: 'candles', on: true, group });
  await home.post('favourite', { id: 'sea', on: true, group });
  const { next_s: longest } = await home.post('rotate', { on: true, group });
  const { next_s: left } = await home.post('light-shows/play', { id: 'long' });
  assert.ok(left > 0 && left <= longest);
  await pause(3000);
  assert.equal((await home.state()).next_s, left);
  // A moment comes and goes over it: the turn still stands.
  await home.post('moment', { id: 'aurora', seconds: 1 });
  await eventually('the moment is over', async () => (await home.state()).moment === null);
  await pause(2000);
  assert.equal((await home.state()).next_s, left);
  await home.post('light-shows/stop', {});
  await pause(3000);
  assert.ok((await home.state()).next_s < left, 'it goes on');
  await home.post('rotate', { on: false, group });

  const slot = play => ({ slots: [{ id: 's-1', days: [1, 2, 3, 4, 5, 6, 7], start: '00:00', play, every_min: 0, brightness: 50 }] });
  await home.post('light-shows/play', { id: 'long' });
  const evening = await home.post('timetable', slot({ show: 'rings' }));
  assert.deepEqual([evening.show.id, evening.brightness, evening.light_show?.id], ['rings', 50, 'long'], 'it begins below');
  assert.equal((await home.post('timetable', slot(null))).light_show, null, 'but lights off are off');
  await home.post('timetable', { slots: [] });
  await home.post('lights', { on: true, brightness: 100 });
});

test('all of it as one picture, also while another one plays; one to be played goes before', HOW, async () => {
  writeShow('new-one', { seconds: 60, scenes: [{ at: 0, effect: 'rings', second: 7 }] });
  const strip = fetch(`${home.url}api/light-shows/strip?id=new-one`);
  await pause(50);
  assert.equal((await home.post('light-shows/play', { id: 'two-scenes' })).light_show.phase, 'playing');
  const answer = await strip, png = Buffer.from(await answer.arrayBuffer());
  assert.deepEqual([answer.status, answer.headers.get('content-type')], [200, 'image/png']);
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [1000, 64]);
  assert.deepEqual(fs.readFileSync(path.join(folder('new-one'), 'finished', 'tree-1.png')), png, 'it is kept');
  await home.post('light-shows/stop', {});
});

test('if nothing may flash, one that flashes is not played, and one that plays ends', HOW, async () => {
  writeShow('flashes', { seconds: 5, scenes: [{ at: 0, effect: 'bass_drop', second: 23 }] });
  await home.post('light-shows/play', { id: 'flashes' });
  await home.post('lights', { flashing: false });
  assert.equal(await lightShow(), null);
  const { status, error, at_s } = await home.post('light-shows/play', { id: 'flashes' });
  assert.deepEqual([status, error, at_s >= 0], [403, 'flashing', true]);
  const still = await home.post('light-shows/still', { id: 'flashes', at_s: 1, begins: true });
  assert.deepEqual([still.status, still.error, still.at_s], [403, 'flashing', at_s]);
  await home.post('lights', { flashing: true });
});

test('a device gets the song, the time and the moment when it begins', HOW, async () => {
  const messages = [];
  const leaving = new AbortController();
  const answer = await fetch(`${home.url}api/stream?what=light_show`, { signal: leaving.signal });
  const take = openMessages();
  const reading = (async () => {
    for await (const piece of answer.body) {
      for (const { kind, bytes } of take(piece)) if (kind === KINDS.lightShow) messages.push(JSON.parse(Buffer.from(bytes)));
    }
  })().catch(() => {});
  const { received_s, sent_s } = await home.post('light-shows/listener', { id: 'kitchen', name: 'Kitchen', delay_s: 0.1 });
  assert.ok(sent_s >= received_s && sent_s - received_s < 0.1);

  const playing = home.post('light-shows/play', { id: 'with-song' });
  const { show } = await eventually('it is told to load the song', () => messages.find(one => one.show?.phase === 'loading'));
  const song = await fetch(`${home.url}api/light-shows/song?id=${show.id}`);
  assert.deepEqual([song.status, song.headers.get('content-type')], [200, 'audio/wav']);
  assert.equal((await song.arrayBuffer()).byteLength, 8044);
  await home.post('light-shows/listener', { id: 'kitchen', name: 'Kitchen', delay_s: 0.1, ready: show.song });
  assert.equal((await playing).status, 200);
  const begun = await eventually('it is told when', () => messages.find(one => one.show?.phase === 'playing'));
  const in_s = begun.show.starts_s - (await home.post('light-shows/listener', { id: 'kitchen', name: 'Kitchen', delay_s: 0.1 })).sent_s;
  assert.ok(in_s > 2 && in_s < 5, `in ${in_s} s`);
  assert.equal((await home.post('light-shows/measure', {})).error, 'playing');
  await home.post('light-shows/stop', {});
  await eventually('it is told that it is over', () => messages.at(-1).show === null);

  await home.post('light-shows/listeners', { listeners: [{ id: 'kitchen', delay_s: 0.25 }] });
  const [kitchen] = (await eventually('it is told its delay', () => messages.find(one => one.listeners[0]?.wanted))).listeners;
  assert.deepEqual([kitchen.delay_s, kitchen.wanted.delay_s, kitchen.volume], [0.25, 0.25, 1]);
  const beeping = await home.post('light-shows/measure', {});
  assert.deepEqual(beeping.order, ['kitchen', 'kitchen', 'kitchen']);
  await home.post('stream/here', { who: 'kitchen', over: true });
  await eventually('it is gone', () => !messages.at(-1).listeners.length);
  leaving.abort();
  await reading;
});
