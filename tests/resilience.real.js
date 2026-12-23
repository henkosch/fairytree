/* Strings that lose power, answer late, lose messages and move, and a computer
 * with a wild clock: the picture always comes back.
 */
import assert from 'node:assert/strict';
import dgram from 'node:dgram';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { after, before } from 'node:test';
import { pathToFileURL } from 'node:url';
import { flowing, forget, keep, made, picture, QUICK, RETURN_MS, show } from './help/made-up-tree.js';
import { eventually, pause, timed } from './help/wait.js';
import govee from '../drivers/govee.js';
import { now } from '../common/clock.js';
import { drawer, useTree } from '../web/effects/draw.js';
import { EFFECTS } from '../web/effects/index.js';
import livingRoom from '../web/trees/living_room.js';

// The players' computer clock jumps an hour every second, forward and back: nothing may show it.
const wild = path.join(os.tmpdir(), `tree-wild-clock-${process.pid}.mjs`);
fs.writeFileSync(
  wild,
  `const real = Date.now, began = real();
Date.now = () => { const t = real(); return t + (Math.floor((t - began) / 1000) % 2 ? 3600e3 : 0); };`,
);
process.env.NODE_OPTIONS = `--import=${pathToFileURL(wild).href}`;

const lamps = [made(1), made(2)];
const [one, two] = lamps;
const started = now();
let tree;
let saved = null;
let diskFull = false;

before(async () => {
  await Promise.all(lamps.map(l => l.power()));
  tree = await keep(
    [
      { name: 'low', driver: 'govee', address: one.address, id: one.id.slice(-5), leds: 200 },
      { driver: 'govee', address: two.address, leds: 200 },
    ],
    {
      show: { id: 'rings', params: {}, start: started },
      save: configs => {
        if (diskFull) throw new Error('no space left');
        saved = configs;
      },
      pace: QUICK,
    },
  );
  await eventually('both play', () => lamps.every(flowing));
});
after(async () => {
  await tree.close();
  for (const l of lamps) await l.power(false);
  fs.rmSync(wild, { force: true });
});

test('both strings show the same moment, whatever the clock says', async () => {
  forget(lamps);
  const began = now();
  // So many frames, however long a busy computer takes for them.
  await eventually('enough frames', () => lamps.every(l => l.frames.length >= 60), 30000);
  const took = now() - began;
  // Now, before the comparing: it keeps this process busy, and what comes meanwhile would look late.
  const recorded = lamps.map(l => l.frames.slice());
  // Which moment each frame shows: the one it resembles most. No two moments of the rings look alike.
  useTree(livingRoom);
  const effect = EFFECTS.find(e => e.id === 'rings');
  const from = Math.floor((began - started - 1) * 30);
  const span = Math.ceil((took + 2) * 30);
  const usual = [];
  for (const [k, lamp] of lamps.entries()) {
    assert.ok(recorded[k].length < 32 * took + 10, `${recorded[k].length} frames in ${took} s`);
    assert.deepEqual(lamp.faults, []);
    const light = await govee.open({ address: lamp.address, leds: 200 });
    const draw = drawer(effect, {}, k + 1);
    const expected = Array.from({ length: span }, (_, i) =>
      light.correct(Uint8Array.from(draw((from + i) / 30).flat())),
    );
    light.close();
    const moments = recorded[k].map(({ rgb }) => {
      const off = expected.map(e => e.reduce((sum, v, j) => sum + Math.abs(v - rgb[j]), 0));
      return from + off.indexOf(Math.min(...off));
    });
    assert.ok(
      moments.every((m, i) => !i || m > moments[i - 1]),
      `string ${k + 1}: ${moments.join(' ')}`,
    );
    // How long after its moment a frame arrives. A busy computer makes some late, never one early.
    const lag = recorded[k].map(({ at }, i) => at / 1000 - moments[i] / 30).sort((a, b) => a - b);
    usual[k] = lag[lag.length >> 3];
  }
  assert.ok(Math.abs(usual[0] - usual[1]) < 0.034, 'in step');
});

test('the page is told how they are', async () => {
  await eventually('reports', () => tree.state().every(s => s.fps > 5));
  const [a, b] = tree.state();
  assert.deepEqual(
    [a.name, a.driver, a.leds, a.points, a.ok, a.detail, a.playing],
    ['low', 'govee', 200, 200, true, '', true],
  );
  assert.equal(b.name, '');
  assert.ok(a.seen_s <= 1);
  assert.equal(saved[1].id, two.id, 'a string given by its address only is remembered by its id');
});

test('a player that starts again finds its way back into the pictures of a browser', async () => {
  const start = now() + 0.5;
  const [first] = tree.players();
  const rgb = Buffer.alloc(3 * 200 * 30, 180).toString('base64');
  let from = 0;
  const send = () => {
    while (from < (now() - start) * 30 + 30) {
      tree.addPictures(from, [
        { leds: 200, rgb },
        { leds: 200, rgb },
      ]);
      from += 30;
    }
  };
  tree.setLive({ start });
  const sending = setInterval(send, 200).unref();
  const covered = lamp => picture(lamp)?.every(v => v >= 180);
  await eventually('on both', () => lamps.every(covered));
  process.kill(first, 'SIGKILL');
  await eventually('a new player', () => tree.players()[0] && tree.players()[0] !== first);
  forget(lamps);
  await eventually('on both again', () => lamps.every(covered), 20000);
  assert.ok(
    two.frames.every(f => f.rgb.every(v => v >= 180)),
    'the other one was left alone',
  );
  clearInterval(sending);
  tree.setLive({ start, end: now() });
  await eventually('the show is back', () => lamps.every(l => !covered(l) && flowing(l)));
});

test('a power cut: the other string goes on, and the picture comes back', async () => {
  await one.power(false);
  forget(lamps);
  await eventually('noticed', () => tree.state()[0].ok === false);
  assert.equal(tree.state()[0].detail, 'no answer');
  await pause(1500);
  assert.ok(tree.state()[1].ok);
  const longest = Math.max(...two.frames.slice(1).map((f, i) => f.at - two.frames[i].at));
  assert.ok(longest < 1200, `the other string waited ${longest} ms`); // not for the missing one
  one.on = 0; // it comes back switched off
  await one.power();
  await eventually('string 1 is back', () => flowing(one), RETURN_MS);
  await eventually('and known to be', () => tree.state()[0].ok, RETURN_MS);
});

test('late answers and lost messages: it goes on, or comes back', async () => {
  two.delay = 1e6; // later than anybody waits
  try {
    await eventually('given up on', () => tree.state()[1].ok === false);
    await eventually('but it still gets its frames', () => flowing(two));
  } finally {
    two.delay = 0;
  }
  await eventually('trusted again', () => tree.state()[1].ok, RETURN_MS);
  let k = 0;
  two.deaf = () => ++k % 3 === 0;
  await pause(1500);
  await eventually('still playing', () => flowing(two));
  two.deaf = () => false;
  await eventually('well', () => tree.state()[1].ok && flowing(two), RETURN_MS);
  assert.deepEqual(two.faults, []);
});

test('a string that moved is found by its id, also when nothing can be saved', async () => {
  diskFull = true;
  await two.moveTo('127.0.0.4');
  forget([two]);
  await eventually('string 2 plays at its new address', () => flowing(two), RETURN_MS);
  await eventually('and that is known', () => tree.state()[1].playing, RETURN_MS);
  assert.equal(saved[1].address, '127.0.0.3');
  diskFull = false;
  await eventually('saved when there is space', () => saved[1].address === '127.0.0.4', RETURN_MS);
  assert.equal(saved[0].address, '127.0.0.2');
});

test('two strings that swapped their addresses both find their half again', async () => {
  await Promise.all(lamps.map(l => l.power(false)));
  await eventually('both gone', () => tree.state().every(s => s.ok === false));
  [one.address, two.address] = [two.address, one.address];
  forget(lamps);
  await Promise.all(lamps.map(l => l.power()));
  await eventually('both well', () => tree.state().every(s => s.ok) && lamps.every(flowing), 2 * RETURN_MS);
  assert.deepEqual(
    saved.map(s => s.address),
    [one.address, two.address],
  );
});

test('after a long absence a lost answer costs only moments', async () => {
  const patient = await keep([{ driver: 'govee', address: one.address, id: one.id, leds: 200 }], {
    show: { id: 'space', params: {}, start: now() },
    pace: { ...QUICK, longest: 60 },
  });
  try {
    await eventually('it plays', () => patient.state()[0].playing);
    await one.power(false);
    await eventually('long pauses', () => patient.state()[0].lost >= 6, 30000); // the next is over 3 s
    await one.power();
    let answers = 0;
    one.deaf = cmd => cmd === 'status' && ++answers === 1; // back, but the first answer gets lost
    await eventually('the first question', () => answers > 1, 10000);
    const took = await timed(() => eventually('it plays', () => patient.state()[0].ok, 10000));
    assert.ok(took < 1500, `${took} ms`);
  } finally {
    one.deaf = () => false;
    await patient.close();
  }
  await eventually('and for the others too', () => tree.state()[0].playing, RETURN_MS);
});

test('a swap between two questions is noticed too, though an answer gets lost', async () => {
  const old = saved.map(s => s.address);
  [one.id, two.id] = [two.id, one.id];
  let lost = 0;
  one.deaf = two.deaf = cmd => cmd === 'scan' && lost++ < 2;
  await eventually('noticed', () => saved[0].address === old[1] && saved[1].address === old[0], 2 * RETURN_MS);
  await eventually('both well', () => tree.state().every(s => s.playing), RETURN_MS);
  assert.ok(lost > 2);
  one.deaf = two.deaf = () => false;
});

test('an effect that fails now and then goes on by itself', async () => {
  show(tree, 'space', { step_s: 0.4, beam: null }); // every fourth of five steps cannot be drawn
  await pause(3500); // the fade, and more than one failure
  forget(lamps);
  await eventually('many different pictures', () => new Set(one.frames.map(f => f.rgb.join())).size > 15, 10000);
  show(tree, 'space');
});

test('players go before the usual programs, unless we were started to stay behind', () => {
  const ours = os.getPriority();
  const theirs = tree.players().map(pid => os.getPriority(pid));
  const { PRIORITY_LOW, PRIORITY_ABOVE_NORMAL } = os.constants.priority;
  if (ours >= PRIORITY_LOW) assert.deepEqual(theirs, [ours, ours]);
  else if (process.platform === 'win32') assert.deepEqual(theirs, [PRIORITY_ABOVE_NORMAL, PRIORITY_ABOVE_NORMAL]);
  else assert.ok(theirs.every(p => p <= ours)); // allowed only to some
});

test('a player that dies or hangs is started again', async () => {
  const [first, second] = tree.players();
  process.kill(first, 'SIGKILL');
  await eventually('a new player', () => tree.players()[0] && tree.players()[0] !== first);
  forget([one]);
  await eventually('and it plays', () => flowing(one), 20000);
  assert.equal(tree.players()[1], second, 'the other one was left alone');
  show(tree, 'pine_mist', { berries: 1e15 }); // never done drawing
  await eventually('stopped', () => tree.players()[1] !== second);
  show(tree, 'space');
  forget(lamps);
  await eventually('playing again', () => lamps.every(flowing), 30000);
});

test('an effect somebody wrote that ends in an endless loop, or makes mistakes, is told about', async () => {
  const code = {
    id: 'own-late',
    file: 'late.js',
    folder: os.tmpdir(),
    version: 'v1',
    files: {
      'late.js': `import { placesOf } from 'magic-fairy-tree';
export default { colors(t, p) {
  if (t > 5 && t < 500) return placesOf(p).map(L => L.nothing.x);
  while (t > 900) t += 0;
  return placesOf(p).map(() => [90, 0, 0]);
} };`,
    },
  };
  const stuck = [];
  const mistakes = [];
  const play = seconds => ({ id: 'own-late', effect: 'own-late', params: {}, start: now() - seconds, code });
  const late = await keep([{ driver: 'simulated', leds: 5 }], {
    show: { id: 'candles', params: {}, start: now() },
    pace: { ...QUICK, hung: 2 },
    stuck: c => {
      stuck.push(c.id);
      late.setShow({ id: 'space', params: {}, start: now() });
    },
    mistake: m => mistakes.push(m),
  });
  try {
    await eventually('it plays', () => late.state()[0].playing, 20000);
    late.setShow(play(10));
    await eventually('the mistake', () => mistakes.length, 10000);
    assert.deepEqual(
      [mistakes[0].id, mistakes[0].version, mistakes[0].problem.file, mistakes[0].problem.line],
      ['own-late', 'v1', 'late.js', 3],
    );
    late.setShow(play(1000));
    await eventually('it is given up', () => stuck.length, 40000);
    await eventually('something else plays', () => late.state()[0].playing, 20000);
    assert.deepEqual(stuck, ['own-late']);
  } finally {
    await late.close();
  }
});

test('a player that hangs now and then, and plays well in between, keeps its effect', async () => {
  const code = {
    id: 'own-odd',
    file: 'odd.js',
    folder: os.tmpdir(),
    version: 'v2',
    files: {
      'odd.js': `import { placesOf } from 'magic-fairy-tree';
const began = performance.now();
export default { colors(t, p) {
  while (performance.now() - began > 5000);
  return placesOf(p).map(() => [90, 0, 0]);
} };`,
    },
  };
  const stuck = [];
  const players = new Set();
  const odd = await keep([{ driver: 'simulated', leds: 5 }], {
    show: { id: 'own-odd', effect: 'own-odd', params: {}, start: now(), code },
    pace: { ...QUICK, hung: 2, forgive: 2 },
    stuck: c => stuck.push(c.id),
  });
  try {
    await eventually(
      'it hung twice',
      () => {
        const [pid] = odd.players();
        if (pid) players.add(pid);
        return players.size === 3;
      },
      60000,
    );
    assert.deepEqual(stuck, []);
  } finally {
    await odd.close();
  }
});

test('a player that cannot even start is tried again, and nothing waits for it', async () => {
  const node = process.execPath;
  const simulated = [{ driver: 'simulated', leds: 5 }];
  const playing = { show: { id: 'candles', params: {}, start: now() }, pace: QUICK };
  process.execPath = path.join(os.tmpdir(), 'no-such-program');
  const trees = [await keep(simulated, playing), await keep(simulated, playing)];
  const [never, later] = trees;
  try {
    await pause(300);
    assert.deepEqual(later.players(), [null]);
    await never.close();
    process.execPath = node;
    await eventually('it plays', () => later.state()[0].playing, 20000);
  } finally {
    process.execPath = node;
    for (const t of trees) await t.close();
  }
});

test('a login only one process can hold: the supervisor makes it, the player uses it', async () => {
  // Lights that forget a login when they get another.
  const lights = dgram.createSocket('udp4');
  let login = 0;
  let logins = 0;
  let good = 0;
  let refused = 0;
  lights.on('message', (raw, from) => {
    const m = JSON.parse(raw);
    const answer = a => lights.send(JSON.stringify(a), from.port, from.address);
    if (m.ask === 'login') {
      login = ++logins;
      return answer({ login });
    }
    if (m.ask === 'mode') return answer({ known: m.login === login && login > 0, live: good > 0 });
    if (m.login === login) good++;
    else refused++;
  });
  await new Promise(r => lights.bind(0, '127.0.0.1', r));
  const other = await keep([{ driver: 'one_login', port: lights.address().port }], {
    show: { id: 'candles', params: {}, start: now() },
    pace: QUICK,
  });
  try {
    await eventually('it plays', () => good > 30);
    assert.deepEqual([logins, refused], [1, 0]);
    login = 0;
    good = 0; // the lights were without power
    await eventually('it plays again', () => good > 30, RETURN_MS);
    assert.equal(logins, 2);
    process.kill(other.players()[0], 'SIGKILL');
    good = 0;
    await eventually('a new player has the login too', () => good > 30, 20000);
    assert.equal(logins, 2);
    assert.ok(!JSON.stringify(other.state()).includes('login":'));
  } finally {
    await other.close();
    lights.close();
  }
});

test('at the end the lights get their own mode back', async () => {
  await tree.close();
  await eventually('out of DreamView', () => lamps.every(l => l.streaming === 0), 1000);
});
