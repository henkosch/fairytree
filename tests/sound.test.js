/* What effects move to: the made-up rhythm, what a microphone hears, the way from one to the
 * other, and that all who draw show the same. With made-up clocks; on lights and in a browser:
 * music.real.js, sound-device.real.js.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { directRun } from '../player/direct.js';
import { openMixer } from '../player/mixer.js';
import { tryOut } from '../player/trial.js';
import { openInside } from '../effects/engine/inside.js';
import * as draw from '../effects/engine/draw.js';
import { openAsked } from '../effects/engine/hearing/asked.js';
import { openHeard } from '../effects/engine/hearing/heard.js';
import { openHearing } from '../effects/engine/hearing/hearing.js';
import { openLine } from '../effects/engine/hearing/line.js';
import { SILENCE } from '../effects/engine/hearing/sound.js';
import { SONG_S, madeUpSound } from '../effects/engine/hearing/rhythm.js';
import { openToSound } from '../effects/engine/hearing/to-sound.js';
import { flashWatcher, secondsOf, watchFlashes } from '../effects/engine/flashing.js';
import { EFFECTS } from '../effects/index.js';
import livingRoom from '../shared/trees/living_room.js';
import { openLateness } from '../shared/lateness.js';
import { carryOverMusic } from '../server/former-music.js';
import { effectsOf } from '../server/own-files.js';
import { openStore } from '../server/store.js';
import { treeOf } from '../tools/lib/measure.js';
import { RATE, samplesOf, silence, song } from '../tools/lib/made-up-song.js';

const FPS = 30;
const named = id => EFFECTS.find(effect => effect.id === id);
const LOUDNESSES = ['level', 'bass', 'middle', 'treble', 'swell'];

// ------------------------------------------------------------- the made-up rhythm
test('the made-up rhythm is the same whoever asks, whenever and in whatever order', () => {
  const moments = [100.3, 0, 7.77, 5000, 100.3];
  const plain = ({ ago, ...sound }) => structuredClone({ ...sound, before: ago(1.5) });
  const first = moments.map(moment => plain(madeUpSound(moment)));
  const again = moments.toReversed().map(moment => plain(madeUpSound(moment))).reverse();
  assert.deepEqual(first, again);
});

test('it is music: beats at 110 a minute, parts without bass, a drive, and nothing that jumps back', () => {
  const sounds = Array.from({ length: 80 * FPS }, (_, i) => madeUpSound(i / FPS));
  for (const [i, sound] of sounds.entries()) {
    for (const name of LOUDNESSES) assert.ok(sound[name] >= 0 && sound[name] <= 1, name);
    assert.ok(sound.pitches.length === 6 && sound.beat >= 0 && sound.beat <= 1);
    assert.ok(sound.beats.every(({ age, strength }, k, all) => age >= 0 && age < 8 && strength > 0 && (!k || age < all[k - 1].age)));
    const before = sounds[i - 1] ?? sound;
    assert.ok(sound.flow >= before.flow && sound.flow < before.flow + 0.05, 'also from one song to the next');
    assert.ok(sound.beats.at(-1).number - before.beats.at(-1).number <= 1);
  }
  const bassIn = (from, to) => Math.max(...sounds.slice(from * FPS, to * FPS).map(({ bass }) => bass));
  assert.ok(bassIn(1, 8) > 0.8 && bassIn(10, 17) < 0.1, 'the bass goes, and comes back');
  const swellIn = second => sounds[second * FPS].swell;
  assert.ok(swellIn(12) < 0.8 * swellIn(6), 'a calm part');
  const strengthAt = second => sounds[second * FPS].beats.at(-1).strength;
  assert.ok(strengthAt(17) > strengthAt(14), 'then it builds up');
});

test('no phrase of it is like another, high strokes come as often as low ones, and the tempo breathes', () => {
  const PHRASE_S = SONG_S / 4;
  const beats = [];
  for (let second = 8; second < SONG_S + 8; second += 1) {
    for (const { number, age, strength, high } of madeUpSound(second).beats) beats[number] ??= { at: second - age, strength, high };
  }
  const all = Object.values(beats).filter(({ at }) => at >= 8 && at < SONG_S);
  const highs = all.filter(({ high, strength }) => high > 0.65 && strength > 0.45).length;
  const lows = all.filter(({ high, strength }) => high < 0.3 && strength > 0.45).length;
  assert.ok(highs > 0.6 * lows && lows > 0.6 * highs, `${highs} high, ${lows} low`);
  const inPhrase = k => all.filter(({ at }) => Math.floor(at / PHRASE_S) === k).map(({ at }) => (at % PHRASE_S).toFixed(1)).join(' ');
  assert.equal(new Set([0, 1, 2, 3].map(inPhrase)).size, 4);
  const paceAt = second => {
    const drums = all.filter(({ at, strength }) => at > second && at < second + 4 && strength > 0.7).map(({ at }) => at);
    return (drums.at(-1) - drums[0]) / Math.round((drums.at(-1) - drums[0]) * 110 / 60);
  };
  assert.ok(Math.abs(paceAt(18) - paceAt(27)) > 0.005);
  // Two strong strokes in a second, and seldom a third at its edge.
  const strong = all.filter(({ strength }) => strength > 0.45).map(({ at }) => at);
  assert.ok(strong.every((at, i) => i < 2 || at - strong[i - 2] > 0.99), 'no more than two strong ones in a second');
});

test('Swinging Planes does not flash to it, on a tree with one long string neither', () => {
  const layout = treeOf('1x200');
  draw.onTree(layout, () => {
    let most = 0;
    for (const { score } of watchFlashes(named('swinging_planes'), {}, { from: 100, seconds: 40 })) most = score;
    assert.ok(most < 1, `${most}`);
  });
  assert.equal(secondsOf(30, true), SONG_S, 'and a check sees the whole song');
  assert.equal(secondsOf(30, false), 30);
});

test('whoever tries an effect of somebody else draws it to a microphone that has heard no beat, too', async () => {
  const text = `import { paintBy, shade } from 'magic-fairy-tree';
export default { sound: true, colors: (time, settings, sound) => paintBy(settings, () => shade([200, 90, 0], sound.beats.at(-1).strength)) };`;
  const [code] = effectsOf({ 'x.js': text });
  const { problem } = await tryOut(code, [null]);
  assert.match(problem.message, /strength/);
  assert.equal(problem.line, 2);
});

// ------------------------------------------------------------- what a microphone hears
/** The pieces of so many seconds of a sound, on a clock that shows `from` at the beginning. */
function piecesOf(sound, seconds, from = 0) {
  const ear = openHearing({ rate: RATE });
  const line = openLine();
  const pieces = [];
  for (let i = 0; i < seconds * 50; i++) {
    ear.hear(samplesOf(sound, 0.02, i / 50));
    if (ear.piece.at !== pieces.at(-1)?.at - from) pieces.push(line('it', ear.piece, from));
  }
  return pieces;
}
const MUSIC = piecesOf(song({ bpm: 120 }), 20, 100);

test('from the rhythm to the microphone it glides, and back when nothing comes any more', () => {
  const heard = openHeard();
  assert.equal(heard.shareAt(100), 0);
  heard.add(MUSIC.filter(({ at }) => at < 110));
  const shares = Array.from({ length: 15 * FPS }, (_, i) => heard.shareAt(100 + i / FPS));
  assert.deepEqual([shares[0], shares[5 * FPS], shares.at(-1)], [0, 1, 0]);
  shares.slice(1).forEach((share, i) => assert.ok(Math.abs(share - shares[i]) < 0.06));
  // A moment without a word is no reason to go: it only gets quiet.
  assert.equal(heard.shareAt(111), 1);
  assert.ok(heard.at(111).swell < 0.4 * heard.at(110).swell);
  // Whoever says that it is over is not waited for; and it may come back in the middle of that.
  heard.end(110);
  assert.ok(heard.shareAt(110.5) < 1);
  const share = heard.shareAt(110.5);
  heard.add(MUSIC.filter(({ at }) => at > 110.49));
  assert.ok(Math.abs(heard.shareAt(110.51) - share) < 0.1);
});

test('whoever came later, or hears some of it twice, has the same sound', () => {
  const [one, other] = [openHeard(), openHeard()];
  one.add(MUSIC);
  other.add(MUSIC.slice(200, 600));
  other.add(MUSIC.slice(500));
  for (const moment of [118.004, 119.9]) {
    assert.deepEqual({ ...one.at(moment), ago: null }, { ...other.at(moment), ago: null });
    assert.deepEqual(one.at(moment).ago(1.23), other.at(moment).ago(1.23));
  }
  const { beats } = one.at(119);
  assert.ok(beats.length > 10 && beats.every(({ age }) => age >= 0 && age < 8));
});

test('one listener after another makes one line', () => {
  const line = openLine();
  const some = [...MUSIC.slice(300, 400).map(piece => line('a', piece, 0)), ...MUSIC.slice(100, 200).map(piece => line('b', piece, 9))];
  for (const [i, piece] of some.entries()) {
    if (!i) continue;
    assert.ok(piece.at > some[i - 1].at && piece.flow >= some[i - 1].flow && piece.flow - some[i - 1].flow < 0.05);
    assert.ok([0, 1].includes(piece.beat.number - some[i - 1].beat.number));
  }
});

test('what comes unevenly is shown equally late, on whatever clock it was made', () => {
  const lateness = openLateness();
  const uneven = number => Math.sin(number * number * 12.9);
  const late = Array.from({ length: 300 }, (_, i) => lateness(5000 + i / FPS, 7 + i / FPS + 0.12 + 0.06 * uneven(i)));
  const after = late.slice(100).map(one => one + 5000 - 7);
  assert.ok(Math.min(...after) > 0.13 && Math.max(...after) < 0.19, 'as late as nearly all of them come');
  assert.ok(Math.max(...after) - Math.min(...after) < 0.03);
  const atHome = openLateness();
  const soon = Array.from({ length: 100 }, (_, i) => atHome(i / FPS, i / FPS + 0.004 + 0.003 * uneven(i)));
  assert.ok(Math.max(...soon.slice(10)) < 0.006, 'at home nothing waits');
});

// ------------------------------------------------------------- what is drawn
const everyString = () => draw.strings().map((_, s) => s);
const drawTo = (effect, heard, how = {}) => {
  const drawers = draw.strings().map((_, s) => draw.drawer(effect, {}, s + 1));
  return openToSound({
    heard, mayFlash: () => true, which: everyString(), draw: (second, sound, which) => which.map(s => drawers[s](second, sound)), ...how,
  });
};
const differs = (one, other) => one.flat(2).reduce((sum, value, i) => sum + Math.abs(value - other.flat(2)[i]), 0) / one.flat(2).length;

test('without a microphone an effect has the rhythm, with one the music, and in between some of both', () => {
  const heard = openHeard();
  const effect = named('swinging_planes');
  const pictures = drawTo(effect, heard);
  const alone = draw.strings().map((_, s) => draw.drawer(effect, {}, s + 1)(7));
  assert.deepEqual(pictures(7, 100), alone);
  heard.add(MUSIC);
  const live = draw.strings().map((_, s) => draw.drawer(effect, {}, s + 1)(17, heard.at(110)));
  assert.deepEqual(pictures(17, 110), live);
  let before = pictures(7, 100);
  for (let i = 1; i < 3 * FPS; i++) {
    const now = pictures(7 + i / FPS, 100 + i / FPS);
    assert.ok(differs(now, before) < 12, 'nothing jumps on the way');
    before = now;
  }
});

test('every string by itself, at any pace, shows what the whole tree shows', () => {
  const heard = openHeard();
  heard.add(MUSIC);
  for (const effect of EFFECTS.filter(one => one.sound)) {
    const whole = drawTo(effect, heard);
    for (const s of everyString()) {
      const own = drawTo(effect, heard, { which: [s] });
      own(1, 104);
      assert.deepEqual(own(13.37, 113.37), [whole(13.37, 113.37)[s]], effect.id);
    }
  }
});

test('where nothing may flash the music is made soft, for all strings alike', () => {
  const heard = openHeard();
  heard.add(piecesOf(song({ bpm: 170 }), 20, 100));
  for (const id of ['ripples', 'equalizer_music', 'bass_drop_music']) {
    const soft = { mayFlash: () => false };
    const [whole, first] = [drawTo(named(id), heard, soft), drawTo(named(id), heard, { ...soft, which: [0] })];
    const watch = flashWatcher(draw.strings());
    let brightest = 0;
    for (let i = 0; i < 18 * FPS; i++) {
      const picture = whole(i / FPS, 100 + i / FPS);
      assert.ok(watch(picture, i).score < 1, id);
      brightest = Math.max(brightest, ...picture.flat(2));
      assert.deepEqual(first(i / FPS, 100 + i / FPS), [picture[0]]);
    }
    assert.ok(brightest > 40, `${id}: ${brightest}`);
  }
});

for (const isThere of [false, true]) test(`the player draws an effect to what it hears${isThere ? ', if that was there before' : ''}`, async () => {
  const heard = openHeard();
  if (isThere) heard.add(MUSIC);
  let time = 100;
  const began = [];
  const mixer = openMixer({
    string: 1,
    clock: () => time,
    heard,
    open: ({ effect }) => directRun(named(effect), livingRoom, { draw, openInside, openToSound }),
    events: { began: show => began.push(show.id), refused: assert.fail, mistake: assert.fail, ended: assert.fail },
  });
  if (isThere) time = 110;
  await mixer.show({ id: 'lanterns', params: {}, start: 90 });
  mixer.putOnWhatIsReady();
  heard.add(MUSIC);
  time = 110;
  mixer.catchUp();
  assert.deepEqual(mixer.picture(), draw.drawer(named('lanterns'), {}, 1)(20, heard.at(110)));
  assert.deepEqual(began, ['lanterns']);
  mixer.close();
});

test('an effect behind a fence is asked again and again, one picture at a time', async () => {
  const heard = openHeard();
  heard.add(MUSIC);
  const inside = openInside();
  inside.take({ default: named('lanterns') });
  const asked = [];
  const run = {
    leds: draw.strings().map(string => string.length),
    async frames(from, count, params, how) {
      asked.push(how.to.pieces.length);
      if (asked.length === 3) throw new Error('a mistake');
      return { frames: inside.frames({ from, count, params, ...how }) };
    },
  };
  const pictureAt = openAsked(run, heard);
  const settled = () => new Promise(done => setImmediate(done));
  assert.equal(pictureAt(10, 110, {}), null);
  assert.equal(pictureAt(10, 110, {}), null);
  await settled();
  assert.equal(asked.length, 1, 'not while it waits');
  const wanted = draw.strings().map((_, s) => draw.drawer(named('lanterns'), {}, s + 1)(10, heard.at(110)));
  assert.deepEqual(pictureAt(10.1, 110.1, {}).map(string => string.map(colour => [...colour])), wanted);
  await settled();
  assert.ok(asked[0] > 400 && asked[1] === 0, 'it is told only what it does not know yet');
  pictureAt(10.2, 110.2, {});
  await settled();
  assert.throws(() => pictureAt(10.3, 110.3, {}), /a mistake/);
  assert.ok(pictureAt(10.3, 110.3, {}), 'and then it goes on');
});

test('in silence every effect goes on softly', () => {
  const heard = openHeard();
  heard.add(piecesOf(silence(), 20, 100));
  for (const effect of EFFECTS.filter(one => one.sound)) {
    const pictures = drawTo(effect, heard);
    let darkSince = null;
    for (let i = 11 * FPS; i < 19 * FPS; i++) {
      const isDark = Math.max(...pictures(i / FPS, 100 + i / FPS).flat(2)) < 20;
      darkSince = isDark ? darkSince ?? i : null;
      assert.ok(!isDark || i - darkSince < 2 * FPS, `${effect.id} is dark for long`);
    }
  }
});

// ------------------------------------------------------------- the page tells the tree
test('the page sends what it hears thirty times a second, a beat at once, and never too many at a time', async t => {
  const { openSoundFeed } = await import('../frontend/panels/music/sound-feed.js');
  t.mock.method(performance, 'now', () => time_ms);
  let time_ms = 0;
  const sent = [];
  const told = [];
  let answers = true;
  const feed = openSoundFeed({
    send: body => new Promise(done => {
      sent.push({ ...body, at: time_ms });
      if (answers) done({ by: 'page' });
    }),
    tell: by => told.push(by),
  });
  for (const piece of MUSIC.slice(500, 600)) {
    time_ms += 20;
    feed.add([piece]);
    await null;
  }
  const beats = new Set(MUSIC.slice(500, 600).map(({ beat }) => beat.number)).size;
  time_ms += 40;
  feed.add([MUSIC[600]]);
  await null;
  assert.ok(sent.length >= 50 && sent.length <= 50 + beats, `${sent.length} in two seconds`);
  assert.equal(sent.flatMap(({ pieces }) => pieces).length, 101, 'nothing is lost');
  assert.equal(told.at(-1), 'page');
  answers = false;
  const before = sent.length;
  for (const piece of MUSIC.slice(601, 700)) {
    time_ms += 20;
    feed.add([piece]);
    await null;
  }
  assert.ok(sent.length - before <= 5, 'five are on their way, and what comes then waits');
  feed.stop();
  assert.deepEqual([sent.at(-1).over, sent.at(-1).listener], [true, sent[0].listener]);
});

// ------------------------------------------------------------- an installation from before
test('a tree in the former mode of following music gets that effect as its show, and keeps its microphone', t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'tree-former-'));
  t.after(() => fs.rmSync(folder, { recursive: true, force: true }));
  const files = { lightsFile: 'settings', turnsFile: 'favourites' };
  function carried(name, { settings, show, favourites }) {
    const store = openStore(path.join(folder, name));
    store.write('settings', settings);
    if (show) store.write('show', show);
    if (favourites) store.write('favourites', favourites);
    carryOverMusic(store, files);
    const now = [store.read('settings'), store.read('show')?.id, store.read('favourites').rotate];
    carryOverMusic(store, files);
    assert.deepEqual(store.read('settings'), now[0], 'once is enough');
    return now;
  }
  const music = { on: true, effect: 'equalizer', sensitivity: 0.3, device: '0a1b2c' };
  const microphone = { device: '0a1b2c', sensitivity: 0.3 };
  const velvet = { id: 'velvet', params: {} };
  const turning = { groups: [], rotate: true };
  assert.deepEqual(
    carried('on', { settings: { brightness: 40, music }, show: velvet, favourites: turning }),
    [{ brightness: 40, microphone }, 'equalizer_music', false],
  );
  assert.deepEqual(
    carried('off', { settings: { music: { ...music, on: false } }, show: velvet, favourites: turning }),
    [{ microphone }, 'velvet', true],
  );
  assert.deepEqual(carried('dark', { settings: { music }, show: { id: null, params: {} } }), [{ microphone }, null, false]);
  assert.deepEqual(carried('new', { settings: { brightness: 40 } }), [{ brightness: 40 }, undefined, false]);
  for (const id of ['ripples', 'sparks', 'whirl', 'marbles', 'lanterns', 'sheets', 'swinging_planes']) assert.ok(named(id));
});

test('a page that comes later has the beats and the flow of the tree, or both would show something else', () => {
  const pieceOf = (at, number, flow) => ({ ...SILENCE, at, flow, beat: { number, at, strength: 1, high: 0 } });
  const onTree = openLine();
  onTree('device', pieceOf(1, 0, 0), 0);
  const told = onTree('device', pieceOf(20, 40, 12), 0);
  const { beat, flow } = openLine()('tree', told, 100, { isOneLine: true });
  assert.deepEqual([beat.number, flow], [40, 12]);
  // Somebody else listens: soon after, it goes on; after a long silence the numbers are its own.
  assert.equal(onTree('page', pieceOf(21, 3, 1), 0).beat.number, 40);
  assert.equal(onTree('another page', pieceOf(60, 3, 1), 0).beat.number, 3);
});
