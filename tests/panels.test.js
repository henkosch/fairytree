/* What the larger panels know, without a page: the undo of the lab, the answers
 * of the setup, and what the effect editor says about a mistake. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { fakePage } from './help/fake-page.js';

globalThis.localStorage = { getItem: () => null, setItem() {} };
const { need, t, has } = await import('../frontend/ui/i18n.js');
const { doubtAbout, troubleOf } = await import('../frontend/panels/code/problems.js');
const { loadParser } = await import('../frontend/panels/code/syntax.js');
await loadParser();
const { openHistory } = await import('../frontend/panels/lab/history.js');
const { read } = await import('../frontend/panels/lab/files.js');
const { addLights, answersFrom, hasLights, hasString, isSaved, ledsOf, noteRefused, placed, toSave } = await import(
  '../frontend/panels/setup/answers.js'
);
const { openMaps } = await import('../frontend/panels/setup/maps.js');
await need('code');

// ------------------------------------------------------------------- the lab
/** A work that is only a number, and what undo and redo make of it. */
function openWork(kept) {
  const history = openHistory(kept);
  const work = { now: 0, history };
  work.edit = (next, what) => {
    history.note(work.now, what);
    work.now = next;
  };
  work.undo = () => {
    work.now = history.undo(work.now) ?? work.now;
  };
  work.redo = () => {
    work.now = history.redo(work.now) ?? work.now;
  };
  return work;
}

test('undo goes back step by step, redo forth, and another change ends what was undone', () => {
  const work = openWork();
  assert.deepEqual([work.history.canUndo, work.history.canRedo], [false, false]);
  work.edit(1);
  work.edit(2);
  work.undo();
  assert.deepEqual([work.now, work.history.canUndo, work.history.canRedo], [1, true, true]);
  work.redo();
  assert.equal(work.now, 2);
  work.undo();
  work.edit(5);
  assert.equal(work.history.canRedo, false);
  work.undo();
  work.undo();
  work.undo();
  assert.equal(work.now, 0, 'nothing is before the first one');
});

test('a slider that is dragged is one step, until it is let go', () => {
  const work = openWork();
  for (const value of [1, 2, 3]) work.edit(value, '0 size');
  work.edit(4, '0 speed');
  work.history.letGo();
  work.edit(5, '0 speed');
  const seen = [];
  while (work.history.canUndo) {
    work.undo();
    seen.push(work.now);
  }
  assert.deepEqual(seen, [4, 3, 0]);
});

test('a lab that is opened again can still undo, and a saved work does not lead to other surprises', () => {
  const first = openWork();
  first.edit(1);
  first.edit(2);
  const work = openWork(first.history.states());
  work.now = 2;
  // Every even one was made by chance.
  const isByChance = state => state % 2 === 0;
  work.edit(3);
  work.edit(5);
  work.history.goOnAs(state => state * 100, { now: 5, isByChance });
  work.now = 500;
  work.undo();
  work.undo();
  assert.equal(work.now, 200);
  assert.equal(work.history.canUndo, false, 'what was before the last surprise is another work');
});

test('a recipe from a file gets an id of its own, and a bad one says what is wrong', () => {
  const good = JSON.stringify({ id: 'r-hearth', name: 'Mine', layers: [{ block: 'background' }] });
  assert.deepEqual([read(good).recipe.id, read('\uFEFF' + good).recipe.name], ['r-new', 'Mine']);
  for (const bad of ['', '{', '[]', '7', '{"name":"No layers"}']) {
    assert.equal(read(bad).recipe, null);
    assert.ok(read(bad).problems.length, bad);
  }
});

// ----------------------------------------------------------------- the setup
const nameFor = n => `String ${n}`;
const ON_TREE = {
  revision: 'r1',
  measured: true,
  unmeasured: [1],
  wound: null,
  strings: [
    { name: 'Window', driver: 'govee', address: '192.0.2.1', id: 'AB:CD:EF', leds: 200 },
    { name: '', driver: 'simulated', leds: 0 },
  ],
};

test('the setup begins with what is on the tree', () => {
  const answers = answersFrom(ON_TREE, nameFor);
  assert.deepEqual([answers.had, answers.keep, answers.wound.from], [true, true, 'bottom']);
  assert.deepEqual(
    answers.strings.map(s => [s.name, s.guessed]),
    [
      ['Window', false],
      ['String 2', true],
    ],
  );
  assert.deepEqual(ledsOf(answers), [200, 100], 'until somebody says how many there are');
});

test('lights are known by their address or by their id, with any capitals', () => {
  const answers = answersFrom(ON_TREE, nameFor);
  const known = lights => hasLights(answers, { driver: 'govee', ...lights });
  assert.equal(known({ address: '192.0.2.1' }), true);
  assert.equal(known({ address: '192.0.2.9', id: 'ab:cd:ef' }), true);
  assert.equal(known({ address: '192.0.2.9', id: 'CD:EF' }), false, 'only the end of it');
  assert.equal(known({ address: '192.0.2.9', id: '11:22' }), false);
  assert.equal(known({ driver: 'other', address: '192.0.2.1' }), false);
});

test('a string that is refused moves here only if it is one of another tree itself', () => {
  const answers = answersFrom(ON_TREE, nameFor);
  const [string] = answers.strings;
  noteRefused(string, { key: 'overlaps', tree: '2' });
  assert.ok(!('move' in toSave(answers).strings[0]), 'it only writes to the same part as one there');
  noteRefused(string, { key: 'elsewhere', tree: '2' });
  assert.equal(toSave(answers).strings[0].move, true);
});

test('lights that are added get a free name, and what only the setup knows stays here', () => {
  const answers = answersFrom({ ...ON_TREE, measured: false }, nameFor);
  addLights(answers, { driver: 'govee', address: '192.0.2.2', id: 'X', leds: 50, name: 'H80C4', tree: '2' }, nameFor);
  const { strings, wound, revision } = toSave(answers);
  assert.equal(revision, 'r1');
  assert.ok(wound);
  assert.deepEqual(strings.at(-1), {
    driver: 'govee',
    name: 'String 3',
    leds: 50,
    move: true,
    address: '192.0.2.2',
    id: 'X',
  });
  assert.equal('wound' in toSave({ ...answers, keep: true }), false, 'a measured layout is not made anew');
});

test('one controller may have several strings, and what only its driver knows is kept', () => {
  const answers = answersFrom({ ...ON_TREE, strings: [] }, nameFor);
  const node = { driver: 'dmx', address: '192.0.2.5', universe: 0 };
  addLights(answers, { ...node, name: 'Node', order: 'GRB' }, nameFor);
  assert.equal(hasLights(answers, { ...node, universe: 4 }), true, 'the search does not offer it again');
  assert.equal(hasString(answers, node), true);
  assert.equal(hasString(answers, { ...node, universe: 4 }), false);
  const [{ order, universe }] = toSave(answers).strings;
  assert.deepEqual([order, universe], ['GRB', 0]);
});

/** What the part about the lights' own maps draws, as [texts, keys of its buttons]. */
async function maps({ known = [], flat = [], answers, taken = () => {}, takeMaps }) {
  let drawn = [];
  const requests = { maps: async () => ({ known, flat }), takeMaps };
  const part = openMaps({ requests, draw: () => draw(), taken });
  function draw() {
    drawn = part.draw(answers);
  }
  await part.look();
  draw();
  const buttons = () => drawn.flatMap(one => one.children).filter(one => one.dataset?.key);
  return {
    says: () => drawn.map(one => one.textContent).join(' '),
    keys: () => buttons().map(one => one.dataset.key),
    press: key => buttons().find(one => one.dataset.key === key).onclick(),
  };
}

test('positions measured in the app of the lights are offered, and never replace measured ones unasked', async () => {
  await need('setup');
  fakePage();
  const isGuessed = answersFrom({ ...ON_TREE, measured: false, unmeasured: [] }, nameFor);
  assert.equal(isSaved(isGuessed), true);
  const taken = [];
  const takeMaps = async which => {
    taken.push(which);
    return ON_TREE;
  };
  const fresh = await maps({ known: [1], answers: isGuessed, takeMaps });
  assert.match(fresh.says(), /String 2/, 'which one it is');
  await fresh.press('setup.maps_take');
  assert.deepEqual(taken, [{ revision: 'r1', anew: false }]);

  const isMeasured = answersFrom({ ...ON_TREE, unmeasured: [] }, nameFor);
  const again = await maps({ known: [0, 1], answers: isMeasured, takeMaps });
  again.press('setup.maps_take');
  assert.equal(taken.length, 1, 'first it is asked');
  assert.deepEqual(again.keys(), ['setup.maps_replace', 'setup.maps_leave']);
  again.press('setup.maps_leave');
  assert.deepEqual(again.keys(), ['setup.maps_take']);
  again.press('setup.maps_take');
  await again.press('setup.maps_replace');
  assert.deepEqual(taken[1], { revision: 'r1', anew: true });

  assert.deepEqual((await maps({ flat: [0], answers: isGuessed })).says(), t('setup.maps_flat'));
  assert.equal((await maps({ answers: isGuessed })).says(), '');

  isGuessed.strings[0].name = 'Door';
  assert.equal(isSaved(isGuessed), false);
  placed(isGuessed, { revision: 'r2', measured: true, unmeasured: [0] });
  assert.deepEqual([isGuessed.keep, isGuessed.strings[0].name, isGuessed.strings[0].guessed], [true, 'Door', true]);
});

// --------------------------------------------------------------- the effect editor
const program = line =>
  `import { glow } from 'magic-fairy-tree';\nexport default { colors: (time, settings) => ${line} };`;

test('what is wrong is said with its line, and what can be done about it', () => {
  const unknown = troubleOf({ message: 'blank is not defined', line: 2 }, program('blank(settings, [0, 0, 0])'), t, has);
  assert.deepEqual([unknown.line, unknown.fix], [2, 'blank']);
  const foreign = "import x from './beside.js';\nexport default { colors: () => [] };";
  assert.deepEqual(troubleOf({ message: 'Failed to fetch' }, foreign, t, has).line, 1);
  assert.equal(troubleOf({ flashing: true }, program('[]'), t, has).said, t('code.flashes'));
});

test('a program that runs may still be told of something that no tree could show', () => {
  assert.equal(doubtAbout(program('[]'), t), null);
  assert.match(doubtAbout(program('[Math.random()]'), t).said, /Math\.random/);
});

// --------------------------------------------------------------- other light programs
test('what another light program sends is said with what can be done about it', async () => {
  const { arriving } = await import('../frontend/panels/programs/arriving.js');
  await need('programs');
  const all = { from: '192.0.2.5', leds: 450, sent: { first: 0, leds: 450 }, trouble: null, why: null };
  const said = changes => {
    const { texts, canResume } = arriving({ ...all, ...changes });
    for (const [key] of texts) assert.ok(has(key), key);
    return [texts.map(([key]) => key.split('.')[1]).join(' '), canResume];
  };
  assert.deepEqual(said({}), ['plays', false]);
  assert.deepEqual(said({ from: null, sent: null }), ['nothing', false]);
  assert.deepEqual(said({ sent: null }), ['plays', false]);
  assert.deepEqual(said({ why: 'chosen' }), ['chosen', true]);
  assert.deepEqual(said({ why: 'flashing' }), ['flashing', true]);
  assert.deepEqual(said({ why: 'lights' }), ['lights_off', false]);
  assert.deepEqual(said({ why: 'moment' }), ['moment', false]);
  assert.deepEqual(said({ sent: { first: 0, leds: 300 } }), ['plays too_few', false]);
  assert.deepEqual(said({ sent: { first: 0, leds: 500 } }), ['plays too_many', false]);
  assert.deepEqual(said({ sent: { first: 900, leds: 1350 } }), ['plays starts_late', false]);
  assert.deepEqual(said({ trouble: 'port taken' }), ['port_taken', false]);
  assert.match(t('programs.too_few', { sent: 300, leds: 450 }), /300.*450.*450/);
});
