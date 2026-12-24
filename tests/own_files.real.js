/* Whatever happens to the files in data/effects, the tree goes on: tried with
 * the module itself, so a trial may be impatient. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { after } from 'node:test';
import { openSerialQueue } from '../server/lib/serial-queue.js';
import { tryOut } from '../player/drawing/trial.js';
import { openOwnEffects } from '../server/shows/own-effects.js';
import { effectsOf } from '../server/shows/own-effect-files.js';
import { openStore } from '../server/storage/store.js';
import { treeOf } from '../tools/lib/measure.js';
import { eventually, pause } from './help/wait.js';

const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), 'tree-own-'));
const opened = [];
after(() => {
  opened.forEach(o => o.close());
  fs.rmSync(ROOT, { recursive: true, force: true });
});
const head = "import { placesOf } from 'magic-fairy-tree';\n";
const plain = (colour = '[90, 20, 0]') =>
  `${head}export default { defaults: { lean: 1 }, colors: (t, p) => placesOf(p).map(() => ${colour}) };\n`;
const layout = { strings: [{ points: Array.from({ length: 30 }, (_, i) => [Math.cos(i), Math.sin(i), i / 3]) }] };
let count = 0;
/** A data folder with these files, and what watches it. */
function begin(files, { patience_s, ...options } = {}, folder = path.join(ROOT, String(++count))) {
  const dir = path.join(folder, 'effects');
  const changes = [];
  const write = (name, text) => fs.writeFileSync(path.join(dir, name), text);
  fs.mkdirSync(dir, { recursive: true });
  for (const [name, text] of Object.entries(files)) write(name, text);
  const own = openOwnEffects({
    store: openStore(folder),
    version: '1',
    player: { tryEffect: (code, layouts) => tryOut(code, layouts, { patience_s }) },
    layouts: () => [layout],
    changed: id => changes.push(id),
    ...options,
  });
  opened.push(own);
  const until = (what, is) =>
    eventually(
      what,
      () => is(own.state()) && own.state(),
      40000,
      () => JSON.stringify(own.state()),
    );
  return {
    own,
    dir,
    folder,
    changes,
    write,
    until,
    ids: () => own.state().effects.map(e => e.id),
    broken: file => own.state().broken.find(b => b.file === file)?.message ?? '',
  };
}

test('a file or folder that cannot be read for a moment is not gone', { timeout: 60000 }, async t => {
  const a = begin({ 'snow.js': plain(), '_part.js': 'export {};\n' });
  await a.until('it is there', s => s.effects.length);
  const { version } = a.own.state().effects[0];
  const locked = new Set();
  const { readFileSync } = fs;
  const { readdir } = fs.promises;
  let shut = false;
  t.mock.method(fs, 'readFileSync', (file, ...rest) => {
    if (locked.has(path.basename(String(file)))) throw Object.assign(new Error('busy'), { code: 'EBUSY' });
    return readFileSync(file, ...rest);
  });
  t.mock.method(fs.promises, 'readdir', (...args) =>
    shut ? Promise.reject(Object.assign(new Error('shut'), { code: 'EACCES' })) : readdir(...args),
  );
  locked.add('snow.js');
  a.write('snow.js', plain('[0, 0, 90]'));
  await a.until('it says so', () => /cannot be read/.test(a.broken('snow.js')));
  // The one before goes on.
  assert.deepEqual(a.ids(), ['own-snow']);
  assert.equal(a.own.state().effects[0].version, version);
  locked.clear();
  locked.add('_part.js');
  await pause(2500);
  assert.deepEqual(a.ids(), ['own-snow']);
  locked.clear();
  await a.until('the new one', s => s.effects[0].version !== version && !s.broken.length);
  shut = true;
  await pause(2500);
  assert.deepEqual(a.ids(), ['own-snow'], 'a folder that cannot be opened');
  shut = false;
  fs.rmSync(path.join(a.dir, 'snow.js'));
  await a.until('really gone', s => !s.effects.length);
});

test('a layout that changes there and back while they are tried costs no good effect', { timeout: 90000 }, async () => {
  const thirty = 'export default { colors: () => Array.from({ length: 30 }, () => [90, 20, 0]) };\n';
  const files = ['a', 'b', 'c', 'd'].map(name => [name + '.js', thirty]);
  const other = treeOf('1x40');
  let now = layout;
  let ready = 0;
  const a = begin(Object.fromEntries(files), {
    layouts: () => [now],
    changed() {
      // The first ones are ready, the others are still to come.
      if (ready++) return;
      now = other;
      a.own.again();
    },
  });
  await a.until('all are ready, or refused on the other layout', s => s.effects.length + s.broken.length === 4);
  now = layout;
  a.own.again();
  await pause(2500);
  await a.until('all of them', s => s.effects.length === 4);
  assert.deepEqual(a.own.state().broken, []);
});

test(
  'too large, two of one name, too much memory, an endless loop: each says what it is, and holds up nobody',
  { timeout: 60000 },
  async () => {
    const a = begin(
      {
        'large.js': plain() + '/'.repeat(300000),
        'good.js': plain(),
        'own-good.js': plain('[0, 90, 0]'),
        'endless.js': `${head}export default { colors(t, p) { while (t > 1) t += 0; return placesOf(p).map(() => [90, 0, 0]); } };\n`,
        'hungry.js': `${head}const all = [];\nexport default { colors(t, p) { for (;;) all.push(new Array(1e5).fill(t)); } };\n`,
        'zebra.js': plain(),
      },
      { patience_s: 6 },
    );
    await a.until(
      'the good ones, though an endless one is before them',
      () => a.ids().includes('own-zebra') && a.ids().includes('own-good'),
    );
    await a.until('the others', s => s.broken.length === 4);
    assert.match(a.broken('large.js'), /larger than 200 kB/);
    assert.match(a.broken('own-good.js'), /own-good.*good\.js/);
    assert.match(a.broken('endless.js'), /endless loop/);
    assert.match(a.broken('hungry.js'), /256 MB/);
    assert.deepEqual(a.ids().sort(), ['own-good', 'own-zebra']);
  },
);

test('slow is not endless, and a computer that was busy gets another chance', { timeout: 60000 }, async () => {
  const slow = ms =>
    `${head}export default { colors(t, p) { const from = performance.now(); while (performance.now() - from < ${ms}); return placesOf(p).map(() => [90, 20, 0]); } };\n`;
  const a = begin({ 'slowish.js': slow(3), 'slow.js': slow(40) }, { patience_s: 3, again: 1500 });
  await a.until('the slower one is refused for its time', () => /ms for a frame/.test(a.broken('slow.js')));
  await a.until('the other one takes its time', () => a.ids().includes('own-slowish'));
  const kept = JSON.parse(fs.readFileSync(path.join(a.folder, 'own_effects.json'), 'utf8'));
  assert.ok(!kept['slow.js']?.bad, 'nothing is held against it for ever');
});

test(
  'after an update or a restart the good text plays at once, even if the file is broken by then',
  { timeout: 60000 },
  async () => {
    const a = begin({ 'snow.js': plain() });
    await a.until('it is there', s => s.effects.length);
    a.own.close();
    a.write('snow.js', 'const x = ;\n');
    const b = begin({}, { version: '2' }, a.folder);
    assert.deepEqual(b.ids(), ['own-snow']);
    assert.match(Object.values(b.own.code('own-snow').files)[0], /90, 20, 0/);
    await b.until('the complaint', s => s.broken.length);
    assert.deepEqual(b.ids(), ['own-snow']);
    b.write('snow.js', plain('[1, 90, 0]'));
    await b.until('repaired', s => !s.broken.length);
    assert.match(Object.values(b.own.code('own-snow').files)[0], /1, 90, 0/);
  },
);

/** Answers in its own time, and remembers what it was asked. */
function slowly() {
  const asked = [];
  return {
    asked,
    ask: answer => async () => {
      asked.push(answer);
      await pause(20);
      return answer;
    },
  };
}
const orReplaced = answer => answer.catch(e => (e.replaced ? 'replaced' : e));

test('settings are measured one at a time, for the newest', async () => {
  const inTurn = openSerialQueue();
  const { asked, ask } = slowly();
  const answers = [1, 2, 3, 4, 5].map(n => orReplaced(inTurn('own-lean', ask(n), { tuning: true })));
  assert.deepEqual(await Promise.all(answers), [1, 'replaced', 'replaced', 'replaced', 5]);
  assert.deepEqual(asked, [1, 5]);
});

test('every question about flashing gets its own answer, whatever is tuned meanwhile', async () => {
  const inTurn = openSerialQueue();
  const { ask } = slowly();
  const question = (subject, answer, tuning) => orReplaced(inTurn(subject, ask(answer), { tuning }));
  const answers = await Promise.all([
    question('snow', 1, true),
    question('blink', 2, false),
    question('blink', 3, false),
    question('blink', 4, true),
    question('snow', 5, true),
    question('blink', 6, true),
  ]);
  assert.deepEqual(answers, [1, 2, 3, 'replaced', 5, 6]);
  await assert.rejects(
    inTurn('snow', async () => {
      throw new Error('broken');
    }),
    /broken/,
  );
  assert.equal(await question('snow', 7, false), 7, 'and it goes on after a mistake');
});

test('of two files with one id the one in use keeps it', { timeout: 60000 }, async () => {
  const a = begin({ 'snowy.js': plain() });
  await a.until('it is there', s => s.effects.length);
  const { version } = a.own.state().effects[0];
  const before = a.changes.length;
  a.write('own-snowy.js', 'const x = ;\n');
  await a.until('the complaint', () => a.broken('own-snowy.js'));
  assert.equal(a.own.state().broken[0].reason, 'twin');
  assert.deepEqual(a.own.state().broken[0].values, { id: 'own-snowy', other: 'snowy.js' });
  a.write('own-snowy.js', plain('[0, 0, 90]'));
  await pause(2500);
  // Nothing happened to the one in use.
  assert.deepEqual(
    a.own.state().effects.map(e => [e.file, e.version]),
    [['snowy.js', version]],
  );
  assert.equal(a.changes.length, before);
  fs.rmSync(path.join(a.dir, 'snowy.js'));
  await a.until('now it is the other one', s => s.effects[0]?.file === 'own-snowy.js' && !s.broken.length);
});

test(
  'first comes what concerns the effect that plays or was taken off, then the newest',
  { timeout: 60000 },
  async () => {
    const bad = 'const x = ;\n';
    const a = begin({ 'snow.js': plain(), 'rain.js': plain('[0, 0, 90]') });
    const files = playing => a.own.state(playing).broken.map(b => b.file);
    await a.until('they are there', s => s.effects.length === 2);
    a.write('snow.js', bad);
    await a.until('the first', s => s.broken.length === 1);
    a.write('a.js', bad);
    await a.until('the second', s => s.broken.length === 2);
    assert.deepEqual(files(), ['a.js', 'snow.js']);
    assert.deepEqual(files('own-snow'), ['snow.js', 'a.js']);
    a.own.ban('own-rain', a.own.code('own-rain').version);
    a.write('b.js', bad);
    await a.until('the last', s => s.broken.length === 4);
    assert.deepEqual(files(), ['rain.js', 'b.js', 'a.js', 'snow.js']);
  },
);

test(
  'one that brings the tree to a standstill is taken off, and a new text gets a new chance',
  { timeout: 60000 },
  async () => {
    const a = begin({ 'snow.js': plain() });
    await a.until('it is there', s => s.effects.length);
    const { version } = a.own.state().effects[0];
    a.own.failed('own-snow', version, { message: 'x is not defined', file: 'snow.js', line: 2 });
    assert.deepEqual(a.own.state().broken, [{ file: 'snow.js', line: 2, message: 'x is not defined', playing: true }]);
    assert.deepEqual(a.ids(), ['own-snow'], 'a mistake now and then: it goes on');
    a.own.ban('own-snow', version);
    assert.deepEqual(a.ids(), []);
    assert.equal(a.changes.at(-1), 'own-snow');
    assert.match(a.broken('snow.js'), /standstill/);
    a.write('snow.js', plain());
    await pause(2500);
    assert.deepEqual(a.ids(), [], 'the same text again');
    a.write('snow.js', plain('[2, 90, 0]'));
    await a.until('another one', s => s.effects.length && !s.broken.length);
  },
);

test('with several trees it has to work on each of them', { timeout: 60000 }, async () => {
  const colours = list => `${head}export default { colors: (t, p) => ${list}.map(() => [90, 20, 0]) };\n`;
  const a = begin(
    { 'good.js': colours('placesOf(p)'), 'fifty.js': colours('Array(50).fill()') },
    { layouts: () => [treeOf('1x50'), treeOf('1x60')] },
  );
  await a.until('both were tried', s => s.effects.length + s.broken.length === 2);
  assert.deepEqual(a.ids(), ['own-good']);
  assert.match(a.broken('fifty.js'), /60 colours/);
});

test('whoever tries an effect of somebody else draws it to a microphone that has heard no beat, too', async () => {
  const text = `import { paintBy, shade } from 'magic-fairy-tree';
export default { sound: true, colors: (time, settings, sound) => paintBy(settings, () => shade([200, 90, 0], sound.beats.at(-1).strength)) };`;
  const { problem } = await tryOut(effectsOf({ 'x.js': text })[0], [layout]);
  assert.match(problem.message, /strength/);
  assert.equal(problem.line, 2);
  const careful = text.replace('sound.beats.at(-1).strength', 'sound.beats.at(-1)?.strength ?? 0.3');
  const { good } = await tryOut(effectsOf({ 'x.js': careful })[0], [layout]);
  assert.equal(good.sound, true);
});
