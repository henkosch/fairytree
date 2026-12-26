/* A light show from its text to its pictures: what is wrong in a show.json is said with its place, the pictures are the
 * same every time, and they are made anew when something in them has changed. Then on a tree, with a clock of its own. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { after } from 'node:test';
import { placesOf } from '../effects/engine/draw.js';
import { flashWatcher, pictureOf as asColours } from '../effects/engine/flashing.js';
import { drawLightShow } from '../player/drawing/light-show.js';
import { openEditorPictures } from '../player/string/editor-pictures.js';
import { hashOfFilms } from '../server/light-shows/films.js';
import { Interrupted, finishedPictures, finishedStrip } from '../server/light-shows/finished.js';
import { openPresence } from '../server/lib/presence.js';
import { openListeners } from '../server/light-shows/listeners.js';
import { STILL_S, openLightShowOnTree } from '../server/light-shows/on-tree.js';
import { isName, readProject } from '../server/light-shows/project.js';
import { stripOf } from '../server/light-shows/strip.js';
import { find } from '../server/shows/catalogue.js';
import { effectsList } from '../tools/lib/effects-list.js';
import { treeOf } from '../tools/lib/measure.js';

const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), 'light-shows-'));
after(() => fs.rmSync(ROOT, { recursive: true, force: true }));

const documentOf = name => fs.readFileSync(path.join(import.meta.dirname, '..', 'docs', 'contracts', name), 'utf8').replaceAll('\r\n', '\n');
const read = show => readProject(typeof show === 'string' ? show : JSON.stringify(show), { id: 'evening', find, codeOf: () => null });
const good = { seconds: 10, scenes: [{ at: 0, effect: 'aurora' }, { at: 5, effect: 'sea' }] };
/** The good one with other scenes, or another word. */
const scenes = (...list) => ({ ...good, scenes: list });
const first = more => scenes({ at: 0, effect: 'aurora', ...more });

test('a mistake is said with its place', () => {
  const wrong = [
    ['{ "seconds": 5, }', 'show.json'],
    ['[]', 'show.json'],
    [{ ...good, secnds: 5 }, 'secnds'],
    [{ scenes: good.scenes }, 'seconds'],
    [{ ...good, seconds: 5000 }, 'seconds'],
    [{ ...good, music: '../song.mp3' }, 'music'],
    [{ ...good, music: 'song.exe' }, 'music'],
    [{ ...good, music: '.mp3' }, 'music'],
    [{ ...good, music: 'C:song.mp3' }, 'music'],
    [{ ...good, name: { fr: 'Soir' } }, 'name.fr'],
    [{ ...good, opening_s: -1 }, 'opening_s'],
    [{ ...good, scenes: {} }, 'scenes'],
    [scenes(), 'scenes'],
    [scenes({ at: 1, effect: 'sea' }), 'scenes[0].at'],
    [first({ melt: 1 }), 'scenes[0].melt'],
    [first({ melt_s: 11 }), 'scenes[0].melt_s'],
    [first({ effect: 'no_such' }), 'scenes[0].effect'],
    [first({ effect: 7 }), 'scenes[0].effect'],
    [scenes({ at: 0 }), 'scenes[0].effect'],
    [first({ sound: 'music' }), 'scenes[0].sound'],
    [first({ sound: 'loud' }), 'scenes[0].sound'],
    [first({ settings: { no_such: 1 } }), 'scenes[0].settings.no_such'],
    [first({ film: 'eye.mkv' }), 'scenes[0].effect'],
    [scenes({ at: 0, film: '../eye.mkv' }), 'scenes[0].film'],
    [scenes({ at: 0, film: 'C:eye.mkv' }), 'scenes[0].film'],
    [scenes({ at: 0, film: 'concat:a.mkv|b.mkv' }), 'scenes[0].film'],
    [scenes({ at: 0, film: null }), 'scenes[0].film'],
    [scenes({ at: 0, film: 'eye.mkv', settings: {} }), 'scenes[0].settings'],
    [scenes({ at: 0, film: 'eye.mkv', second: 1201 }), 'scenes[0].second'],
    [scenes(...good.scenes, { at: 5, effect: null }), 'scenes[2].at'],
    [scenes(...good.scenes, { at: 10, effect: null }), 'scenes[2].at'],
  ];
  for (const [show, place] of wrong) {
    assert.throws(() => read(show), ({ status, message, more }) => {
      assert.deepEqual([status, message, more.place], [422, 'mistake', place], more.what);
      assert.ok(more.what.length > 10);
      return true;
    }, `${JSON.stringify(show)} is taken for good`);
  }
});

test('the example of the document is a good one, and its list of effects is that of the program', () => {
  const [, example] = /```json\n([^]*?)```/.exec(documentOf('light-shows.md'));
  assert.equal(read(example).scenes.length, 5);
  assert.equal(documentOf('effects-list.md'), effectsList(), '`npm run effects-list` writes it anew');
});

test('songs and folders may have names as people give them', () => {
  for (const music of ['Csendes éj.mp3', 'Rock ’n’ roll, live & loud.MP3', '01 - Tél (2026).flac']) assert.equal(read({ ...good, music }).music, music);
  for (const name of ['..', '.', '', 'a/b', 'a\\b', 'a\nb', '.finished']) assert.equal(isName(name), false, name);
});

test('what may be left out is there afterwards', () => {
  const { name, music, opening_s, ending_s, scenes: [scene, dark] } = read(scenes({ at: 0, effect: 'bass_drop_music' }, { at: 4, effect: null }));
  assert.deepEqual([name, music, opening_s, ending_s], [{ en: 'evening' }, null, 0, 1]);
  assert.deepEqual([scene.effect, scene.second, scene.melt_s, scene.sound], ['bass_drop_music', 0, 0, null]);
  assert.deepEqual([dark.effect, dark.code, dark.sound, dark.film], [null, null, null, null]);
  const { scenes: [film] } = read(scenes({ at: 0, film: 'My eye (1).mkv' }));
  assert.deepEqual(film, { at: 0, melt_s: 0, second: 0, effect: null, code: null, params: {}, sound: null, film: 'My eye (1).mkv' });
  const heard = read({ ...good, music: 'My song (1).mp3', scenes: [{ at: 0, effect: 'bass_drop_music' }, { at: 2, effect: 'bass_drop_music', sound: 'silence' }, { at: 4, effect: 'sea' }] });
  assert.deepEqual(heard.scenes.map(({ sound }) => sound), ['music', 'silence', null]);
  assert.deepEqual(read({ ...good, name: { hu: 'Este' } }).name, { hu: 'Este' });
});

const layout = treeOf('1x40');
const SIZE = 3 * 40;
const drawn = async (show, tree = layout) => {
  const { rgb, ...more } = await drawLightShow({ ...show, sounds: {} }, tree);
  return { ...more, rgb: Buffer.from(rgb, 'base64') };
};
const pictureOf = ({ rgb }, second) => rgb.subarray(Math.round(second * 30) * SIZE, (Math.round(second * 30) + 1) * SIZE);
const light = bytes => bytes.reduce((a, b) => a + b, 0);

test('the pictures: always the same bytes, cut or melted from one scene into the next', async () => {
  const project = read({
    seconds: 6, opening_s: 1, ending_s: 1,
    scenes: [{ at: 0, effect: 'aurora', second: 10 }, { at: 2, melt_s: 1, effect: 'sea', second: 5 }, { at: 4, effect: null }, { at: 4.5, effect: 'sea', second: 50 }],
  });
  const one = await drawn(project), two = await drawn(project);
  assert.ok(one.rgb.equals(two.rgb));
  assert.deepEqual([one.leds, one.count, one.rgb.length], [[40], 180, 180 * SIZE]);
  // A scene alone shows what it looks like by itself.
  const alone = async (effect, second) => (await drawn(read({ seconds: 6, ending_s: 0, scenes: [{ at: 0, effect, second }] })));
  const [aurora, sea] = [await alone('aurora', 10), await alone('sea', 5)];
  assert.equal(light(pictureOf(one, 0)), 0);
  assert.ok(pictureOf(one, 1.5).equals(pictureOf(aurora, 1.5)));
  assert.ok(pictureOf(one, 3.5).equals(pictureOf(sea, 1.5)));
  const [from, to, between] = [pictureOf(aurora, 2.5), pictureOf(sea, 0.5), pictureOf(one, 2.5)];
  for (const [i, value] of between.entries()) assert.ok(Math.abs(value - (from[i] + to[i]) / 2) <= 1);
  assert.equal(light(pictureOf(one, 4.2)), 0);
  assert.ok(light(pictureOf(one, 5.9)) < light(pictureOf(one, 5)) / 3, 'it goes back into the dark');
});

test('finished pictures melt like an effect, and the last one stays', async () => {
  const project = read({
    seconds: 5, ending_s: 0,
    scenes: [{ at: 0, film: 'one.mkv' }, { at: 1, melt_s: 1, film: 'two.mkv' }, { at: 3, melt_s: 1, effect: 'sea' }],
  });
  // The first one gets brighter from picture to picture, for half a second; the other one is a single picture.
  const rising = Buffer.concat(Array.from({ length: 15 }, (_, k) => Buffer.alloc(SIZE, 10 * k))), still = Buffer.alloc(SIZE, 40);
  const films = [rising, still, null].map(film => film && film.toString('base64'));
  const one = await drawn({ ...project, scenes: project.scenes.map((scene, i) => ({ ...scene, pictures: films[i] })) });
  assert.deepEqual([0, 0.1, 14 / 30, 0.9, 1, 1.5, 2, 2.9, 3].map(second => pictureOf(one, second)[7]), [0, 30, 140, 140, 140, 90, 40, 40, 40]);
  const sea = await drawn(read({ seconds: 5, ending_s: 0, scenes: [{ at: 0, effect: 'sea' }] }));
  assert.ok(pictureOf(one, 4.5).equals(pictureOf(sea, 1.5)));
});

test('finished pictures are kept, and made anew only when something in them has changed', async () => {
  const folder = path.join(ROOT, 'kept');
  fs.mkdirSync(folder);
  let made = 0;
  const how = { folder, treeId: '1', layout, version: '1', draw: drawLightShow, making: () => made++ };
  const project = read(good), again = more => finishedPictures(project, { ...how, ...more });
  const one = await again();
  assert.ok((await again()).rgb.equals(one.rgb));
  assert.equal(made, 1);
  await finishedPictures({ ...project, name: { en: 'Another name' } }, how);
  assert.equal(made, 1, 'the name is not to be seen');
  await finishedPictures(read(first({ settings: {}, second: 1 })), how);
  await again({ version: '2' });
  await again({ version: '2', layout: treeOf('1x50') });
  assert.equal(made, 4);
  await again({ version: '2', layout: treeOf('1x50'), treeId: '2' });
  assert.equal(made, 5, 'each tree has its own');
  const file = path.join(folder, 'finished', 'tree-2.pictures');
  fs.truncateSync(file, 900);
  await again({ version: '2', layout: treeOf('1x50'), treeId: '2' });
  assert.equal(made, 6, 'one that is not whole is of no use');
  const [here, there] = await Promise.all([again({ version: '3' }), again({ version: '3' })]);
  assert.equal(made, 7, 'who asks twice gets the same');
  assert.equal(here, there);
  assert.deepEqual(fs.readdirSync(path.dirname(file)).sort(), ['tree-1.pictures', 'tree-2.pictures']);
});

test('a film is read once for the key of its pictures, and what is in it counts, not when it was copied', async () => {
  const [folder, copy] = ['films', 'copied'].map(name => path.join(ROOT, name)), project = { scenes: [{ film: 'eye.mkv' }] };
  function write(where, text, second) {
    const file = path.join(where, 'eye.mkv');
    fs.mkdirSync(where, { recursive: true });
    fs.writeFileSync(file, text);
    fs.utimesSync(file, second, second);
  }
  write(folder, 'one', 1000);
  const hash = await hashOfFilms(project, folder);
  write(folder, 'two', 1000);
  assert.equal(await hashOfFilms(project, folder), hash, 'the same size and time: it was not read');
  write(folder, 'two', 2000);
  assert.notEqual(await hashOfFilms(project, folder), hash);
  write(copy, 'one', 3000);
  assert.equal(await hashOfFilms(project, copy), hash);
});

/** Intervals that go on when the test says so. Those of Node 22 go on by themselves after they were cleared while they
 * ran. */
function pretendIntervals(t) {
  const running = new Map();
  let time = 0, count = 0;
  t.mock.method(globalThis, 'setInterval', (run, every) => {
    running.set(++count, { run, every, due: time + every });
    return count;
  });
  t.mock.method(globalThis, 'clearInterval', id => running.delete(id));
  return ms => {
    time += ms;
    for (const [id, one] of running) {
      for (; running.has(id) && one.due <= time; one.due += one.every) one.run();
    }
  };
}
/** A tree with a clock that the test moves on, and what it is told. */
function openTree(t, { shown = 'sea' } = {}) {
  const goOn = pretendIntervals(t);
  const tree = { time: 100, sent: [], ended: [], told: [], over: [], isMeasuring: false, covered: false, mayFlash: true, showChanges: [] };
  const show = { get: () => ({ id: shown }), start: () => 40, onChange: then => tree.showChanges.push(then) };
  tree.lightShow = openLightShowOnTree({
    show, isMeasuring: () => tree.isMeasuring, mayFlash: () => tree.mayFlash, isCovered: () => tree.covered,
    gently: change => change(), clock: () => tree.time,
    showPictures: pictures => tree.sent.push(pictures), endPictures: how => tree.ended.push(how), tellPages: told => tree.told.push(told),
  });
  tree.pass = (seconds, step_ms = 50) => {
    for (let ms = 0; ms < 1000 * seconds; ms += step_ms) {
      tree.time += step_ms / 1000;
      goOn(step_ms);
    }
  };
  return tree;
}
const PICTURES = { leds: [2], count: 90, flashes_at: null, rgb: Buffer.from(Array.from({ length: 90 * 6 }, (_, i) => Math.floor(i / 6) + 1)) };

test('on a tree: every picture once, in time, and it says when it is over', t => {
  const tree = openTree(t), { lightShow } = tree;
  assert.ok(lightShow.reserve(why => tree.over.push(why)));
  const moment = lightShow.inStep(103.123);
  assert.ok(moment >= 103.123 - 1e-9 && moment < 103.123 + 1 / 30 + 1e-9);
  assert.ok(Math.abs((moment - 40) * 30 - Math.round((moment - 40) * 30)) < 1e-6, 'in step with the lights');
  lightShow.begin(PICTURES, { moment, first: 0 });
  assert.ok(lightShow.isOn());
  tree.pass(8);
  // What was sent, by the moment at which it is due.
  const due = tree.sent.flatMap(({ start, from, parts: [{ rgb }] }) => {
    const bytes = Buffer.from(rgb, 'base64');
    return Array.from({ length: bytes.length / 6 }, (_, k) => ({ at: start + (from + k) / 30, value: bytes[6 * k] }));
  });
  const seen = due.filter(({ value }) => value > 0);
  assert.deepEqual(seen.map(({ value }) => value), Array.from({ length: 90 }, (_, k) => k + 1));
  seen.forEach(({ at }, k) => assert.ok(Math.abs(at - moment - k / 30) < 1e-6));
  assert.deepEqual(tree.over, ['over']);
  assert.equal(lightShow.isOn(), false);
  assert.equal(tree.ended.length, 1);
});

/** What the player has for each of its pictures at last: what comes once more takes the place of what it had. */
function waiting({ sent }) {
  const byNumber = new Map();
  for (const { from, parts: [{ rgb }] } of sent) {
    const bytes = Buffer.from(rgb, 'base64');
    for (let k = 0; k < bytes.length / 6; k++) byNumber.set(from + k, bytes[6 * k]);
  }
  return number => byNumber.get(number) ?? null;
}
/** Another value for every ten pictures: 1 at first, and 3 more each second. */
const LONG = { leds: [2], count: 900, flashes_at: null, rgb: Buffer.from(Array.from({ length: 900 * 6 }, (_, i) => Math.floor(i / 60) + 1)) };
test('somebody goes to another place in it, or lets it stand still: what the player has already is told anew', t => {
  const tree = openTree(t), { lightShow } = tree;
  lightShow.reserve(why => tree.over.push(why));
  const moment = lightShow.inStep(103), start = moment - 1.2;
  lightShow.begin(LONG, { moment, first: 0 });
  tree.pass(5);
  const wanted = tree.time + 0.4, jump = lightShow.goTo({ moment: wanted, first: 600 });
  assert.ok(jump >= wanted - 1e-6 && jump < wanted + 1 / 30 + 1e-6);
  const at = Math.round((jump - start) * 30), { from } = tree.sent.at(-1);
  assert.equal(from, at, 'it has them at once');
  const picture = waiting(tree);
  assert.ok(Math.abs(picture(at - 1) - (at - 1 - 36) / 10 - 1) <= 1, 'until then it goes on');
  assert.ok(picture(at) < 12 && picture(at + 6) > 25 && picture(at + 6) < 45, 'one melts into the other');
  assert.equal(picture(at + 15), 62);

  tree.pass(2);
  const stands = lightShow.goTo({ moment: tree.time + 0.4, first: 300, stands: true });
  tree.pass(60);
  const still = Math.round((stands - start) * 30);
  for (const later of [12, 100, 1000]) assert.equal(waiting(tree)(still + later), 31);
  assert.deepEqual(tree.over, [], 'it is not over while it stands');
  lightShow.goTo({ moment: tree.time + 0.4, first: 870 });
  tree.pass(3);
  assert.deepEqual(tree.over, ['over']);
});
test('before it has begun it is dark, wherever somebody goes', t => {
  const tree = openTree(t), { lightShow } = tree;
  lightShow.reserve(() => {});
  const moment = lightShow.inStep(104);
  lightShow.begin(PICTURES, { moment, first: 0 });
  assert.ok(Math.abs(lightShow.goTo({ moment: 100.4, first: 45 }) - moment) < 1e-6);
  tree.pass(5);
  assert.deepEqual([20, 36, 51, 71].map(waiting(tree)), [0, 0, 31, 81], 'it rises out of the dark');
});

test('whoever moves through a show sees each picture at once, without the dark before it, and it can go on from there', t => {
  const tree = openTree(t), { lightShow } = tree;
  lightShow.reserve(why => tree.over.push(why));
  const moment = lightShow.inStep(lightShow.soonest()), numberNow = () => Math.floor((tree.time - moment) * 30);
  assert.ok(moment - tree.time < 0.2);
  lightShow.begin(LONG, { moment, first: 300, stands: true });
  assert.deepEqual([tree.sent.length, waiting(tree)(0)], [1, 31], 'it is told at once, and the first one is no dark one');
  tree.pass(3);
  assert.equal(waiting(tree)(numberNow()), 31);
  // 30 places a second, each three pictures further, up to second 20.
  for (let at = 303; at <= 600; at += 3) {
    lightShow.goTo({ moment: tree.time + STILL_S, first: at, stands: true, isQuick: true });
    tree.pass(0.033, 33);
    const seen = 10 * waiting(tree)(numberNow()) - 1, late_s = (at - seen) / 90;
    assert.ok(late_s < 0.2, `${late_s} s late at ${at}`);
  }
  tree.pass(0.3);
  assert.equal(waiting(tree)(numberNow()), 61, 'the last one is there soon');
  const goesOn = lightShow.goTo({ moment: tree.time + 0.4, first: 600 });
  tree.pass(2.4);
  assert.ok(Math.abs(waiting(tree)(numberNow()) - 61 - 3 * (tree.time - goesOn)) <= 1);
  assert.deepEqual(tree.over, []);
});
test('a picture that stands is worked out once, not anew for every one of the pictures that are sent ahead', t => {
  const tree = openTree(t), { lightShow } = tree, rgb = Buffer.from(LONG.rgb);
  lightShow.reserve(() => {});
  lightShow.begin({ ...LONG, rgb }, { moment: lightShow.inStep(lightShow.soonest()), first: 300, stands: true });
  tree.pass(3);
  const { mock } = t.mock.method(rgb, 'subarray');
  for (let at = 303; at <= 330; at += 3) {
    mock.resetCalls();
    lightShow.goTo({ moment: tree.time + STILL_S, first: at, stands: true, isQuick: true });
    assert.ok(mock.callCount() <= 5, `${mock.callCount()} times`);
    tree.pass(0.033, 33);
  }
});

test('one that is seen at once waits until nothing is left of the one before', t => {
  const tree = openTree(t), { lightShow } = tree;
  lightShow.reserve(() => {});
  lightShow.begin(PICTURES, { moment: lightShow.inStep(lightShow.soonest()), stands: true });
  tree.pass(2);
  lightShow.reserve(() => {});
  const moment = lightShow.soonest();
  assert.ok(moment - tree.time > 1.5 && moment - tree.time < 2, `in ${moment - tree.time} s`);
  lightShow.begin(LONG, { moment, first: 100, stands: true });
  lightShow.goTo({ moment: tree.time + STILL_S, first: 200, stands: true, isQuick: true });
  tree.pass(2);
  assert.equal(waiting(tree)(0), 21, 'it begins with the newest place');
});

/** Everything that the player has at last, on as many LEDs as the layout has. */
function worstFlashOf({ sent }, leds) {
  const byNumber = new Map();
  for (const { from, parts: [{ rgb }] } of sent) {
    const bytes = Buffer.from(rgb, 'base64');
    for (let k = 0; k < bytes.length / 3 / leds[0]; k++) byNumber.set(from + k, bytes.subarray(3 * k * leds[0], 3 * (k + 1) * leds[0]));
  }
  const watch = flashWatcher(placesOf(layout).slice(0, 1)), pictures = [...byNumber].sort(([a], [b]) => a - b);
  return { count: pictures.length, worst: Math.max(...pictures.map(([number, bytes]) => watch(asColours(bytes, leds), number).score)) };
}
/** Half of it dark, half of it bright. */
function darkAndBright() {
  const leds = [layout.strings[0].points.length], count = 900, rgb = Buffer.alloc(count * 3 * leds[0]);
  rgb.fill(255, rgb.length / 2);
  return { leds, count, flashes_at: null, rgb };
}
for (const each of [1, 2, 3, 5, 8, 15, 30]) {
  test(`if nothing may flash, moving wildly through a show does not look like it either, ${each} on each side`, t => {
    const tree = openTree(t), { lightShow } = tree, pictures = darkAndBright();
    tree.mayFlash = false;
    lightShow.reserve(() => {});
    lightShow.begin(pictures, { moment: lightShow.inStep(lightShow.soonest()), stands: true });
    tree.pass(1);
    // Every 33 ms there is another place, and after `each` of them it is on the other side.
    for (let i = 0; i < 300; i++) {
      lightShow.goTo({ moment: tree.time + STILL_S, first: Math.floor(i / each) % 2 ? 10 + i : 500 + i, stands: true, isQuick: true });
      tree.pass(0.033, 33);
    }
    tree.pass(3);
    const { count, worst } = worstFlashOf(tree, pictures.leds);
    assert.ok(count > 300 && worst < 1, `score ${worst}`);
  });
}
test('if nothing may flash, the lights follow slowly, also through dim pictures', t => {
  const tree = openTree(t), { lightShow } = tree;
  tree.mayFlash = false;
  lightShow.reserve(() => {});
  lightShow.begin(LONG, { moment: lightShow.inStep(lightShow.soonest()), first: 0, stands: true });
  tree.pass(1);
  for (let i = 0; i < 150; i++) {
    lightShow.goTo({ moment: tree.time + STILL_S, first: 100 + (i % 9), stands: true, isQuick: true });
    tree.pass(0.033, 33);
  }
  const { parts: [{ rgb }] } = tree.sent.at(-1);
  assert.ok(Buffer.from(rgb, 'base64')[0] >= 10, 'they are nearly there while it still moves');
});

test('if nothing may flash, going from the dark to a bright place and back does not look like it either', t => {
  const tree = openTree(t), { lightShow } = tree, pictures = darkAndBright();
  tree.mayFlash = false;
  lightShow.reserve(() => {});
  const moment = lightShow.inStep(104);
  lightShow.begin(pictures, { moment, first: 0 });
  tree.pass(6);
  for (let i = 0; i < 24; i++) {
    lightShow.goTo({ moment: tree.time + 0.4, first: i % 2 ? 0 : 500 });
    tree.pass(i < 12 ? 0.25 : 1);
  }
  const { count: seen, worst } = worstFlashOf(tree, pictures.leds);
  assert.ok(seen > 500 && worst < 1, `score ${worst}`);
});

test('the player: pictures that come once more take the place of those that wait', () => {
  const pictures = openEditorPictures();
  const some = (from, count, value) => ({ from, leds: 1, rgb: Buffer.alloc(3 * count, value).toString('base64') });
  pictures.set({ start: 10 }, 9);
  pictures.add(some(0, 60, 10), 9);
  const seen = t_s => pictures.over([[0, 0, 0]], t_s)[0][0];
  assert.equal(seen(11.1), 10);
  pictures.add(some(40, 30, 200), 11.1);
  assert.deepEqual([seen(11.3), seen(11.4), seen(12.1)], [10, 200, 200]);
});

test('the whole show as one picture: the time from left to right, the tree from the bottom to the top', async () => {
  const heights = [0, 1], rows = 5, columns = 3, count = 6;
  const onTree = { ...layout, strings: [{ ...layout.strings[0], points: heights.map(z => [0, 0, 100 * z]) }] };
  const rgb = Buffer.alloc(count * 6);
  rgb.set([0, 0, 200], 6 * 1 + 0);       // the lower one in the second picture, the upper one in the last
  rgb.set([90, 0, 0], 6 * 5 + 3);
  const strip = await stripOf({ rgb, leds: [2], count }, onTree, { columns, rows });
  const spots = [];
  for (let i = 0; i < strip.length; i += 3) if (strip.subarray(i, i + 3).some(Boolean)) spots.push([Math.floor(i / 3 / columns), (i / 3) % columns, ...strip.subarray(i, i + 3)]);
  assert.deepEqual(spots, [[0, 2, 90, 0, 0], [4, 0, 0, 0, 200]]);
});

test('that picture is kept beside the others, and made anew when something in the show has changed', async () => {
  const folder = path.join(ROOT, 'strip'), file = path.join(folder, 'finished', 'tree-1.png');
  fs.mkdirSync(folder);
  let timesDrawn = 0;
  const draw = (...show) => {
    timesDrawn++;
    return drawLightShow(...show);
  };
  const stripFor = show => finishedStrip(read(show), { folder, treeId: '1', layout, version: '1', draw });
  const before = await stripFor(good);
  assert.deepEqual(before, fs.readFileSync(file));
  fs.rmSync(path.join(folder, 'finished', 'tree-1.pictures'));
  assert.deepEqual([await stripFor(good), timesDrawn], [before, 1], 'the other pictures are not needed for it');
  const other = await stripFor({ ...good, opening_s: 1.5 });
  assert.equal(timesDrawn, 2);
  assert.ok(!other.equals(before) && other.equals(fs.readFileSync(file)));
});

test('one that was given up for another show is made again by whoever still waits for it', async () => {
  const folder = path.join(ROOT, 'given-up');
  fs.mkdirSync(folder);
  let asked = 0;
  const draw = (...show) => (++asked === 1 ? { scene: 0, problem: { message: 'another one', isInterrupted: true } } : drawLightShow(...show));
  const how = { folder, treeId: '1', layout, version: '1', draw }, project = read(good);
  const [givenUp, again] = await Promise.allSettled([finishedPictures(project, how), finishedPictures(project, how)]);
  assert.ok(givenUp.reason instanceof Interrupted);
  assert.equal(again.value.leds[0], 40);
});

test('it ends when nothing may flash any more, if it flashes, and whoever chose something is not told twice', t => {
  const tree = openTree(t), { lightShow } = tree;
  lightShow.reserve(why => tree.over.push(why));
  lightShow.begin({ ...PICTURES, flashes_at: 1 }, { moment: lightShow.inStep(103), first: 0 });
  tree.pass(4);
  tree.mayFlash = false;
  lightShow.calm();
  assert.equal(lightShow.isOn(), false);
  assert.equal(tree.over.length, 1);
  lightShow.end('chosen');
  assert.equal(tree.over.length, 1);
  tree.isMeasuring = true;
  assert.equal(lightShow.reserve(() => {}), false);
});

test('the devices with the music: who is there, and what somebody else has set for them', t => {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval'] });
  let time = 10, changes = 0;
  const clock = () => time;
  const listeners = openListeners({ changed: () => changes++, clock, presence: openPresence({ clock }) });
  const pass = seconds => {
    for (let i = 0; i < seconds; i++) {
      time++;
      t.mock.timers.tick(1000);
    }
  };
  const settings = () => listeners.state().listeners.map(({ id, delay_s, volume }) => [id, delay_s, volume]);
  assert.ok(listeners.areReady('song'));
  listeners.hear({ id: 'a', name: 'A', delay_s: 0.1 });
  listeners.hear({ id: 'b', name: 'B', ready: 'song' });
  assert.equal(changes, 2);
  listeners.hear({ id: 'b', name: 'B', ready: 'song' });
  assert.equal(changes, 2, 'nothing new');
  assert.equal(listeners.areReady('song'), false);
  listeners.hear({ id: 'a', name: 'A', delay_s: 0.1, ready: 'song' });
  assert.ok(listeners.areReady('song'));

  listeners.set([{ id: 'a', volume: 0.5 }, { id: 'gone', delay_s: 1 }]);
  assert.deepEqual(settings(), [['a', 0.1, 0.5], ['b', 0, 1]]);
  // It says what it had before it heard of that.
  listeners.hear({ id: 'a', name: 'A', delay_s: 0.1, volume: 1 });
  assert.deepEqual(settings()[0], ['a', 0.1, 0.5]);
  const { number } = listeners.state().listeners[0].wanted;
  listeners.hear({ id: 'a', name: 'A', delay_s: 0.3, volume: 0.4, seen: number });
  assert.deepEqual(settings()[0], ['a', 0.3, 0.4], 'and now it was set there again');
  listeners.set([{ id: 'a', heard: 1e9, name: 'nobody' }]);
  assert.equal(listeners.state().listeners[0].name, 'A', 'nothing else can be set');

  const { order, starts_s, turn_s } = listeners.measure();
  assert.deepEqual(order, ['a', 'b', 'a', 'b', 'a', 'b']);
  assert.throws(() => listeners.measure(), /busy/);
  assert.ok(starts_s > time && turn_s > 1);
  for (let i = 0; i < 12; i++) {
    pass(1);
    listeners.hear({ id: 'b', name: 'B' });
  }
  assert.equal(listeners.isMeasuring(), false);
  pass(3);
  assert.deepEqual(settings().map(([id]) => id), ['b'], 'the other has said nothing for long');
  pass(15);
  assert.throws(() => listeners.measure(), /nobody listens/);
  listeners.close();
});

test('a show does not wait for the song of a device that is not heard of, though it stays in the list for longer', t => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  let time = 10;
  const clock = () => time, presence = openPresence({ clock });
  const listeners = openListeners({ changed: () => {}, clock, presence });
  function pass(seconds) {
    for (let i = 0; i < seconds; i++) {
      time++;
      t.mock.timers.tick(1000);
    }
  }
  presence.connect('phone', () => {});
  listeners.hear({ id: 'phone', name: 'Phone' });
  pass(12);
  assert.equal(listeners.areReady('song'), false);
  pass(1);
  assert.deepEqual([listeners.areReady('song'), listeners.count()], [true, 1]);
  presence.hear('phone');
  assert.equal(listeners.areReady('song'), false);
  presence.leave('phone');
  assert.equal(listeners.count(), 0);
  listeners.close();
});
