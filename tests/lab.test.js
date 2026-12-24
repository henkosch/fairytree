import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import { contrast, cut, flashes, flips, light, movement, proper, treeOf } from '../tools/lib/measure.js';
import { BLOCKS } from '../effects/engine/blocks/index.js';
import { fromLink, tidy, toLink } from '../effects/engine/catalogue/settings.js';
import { packRecipe, unpackRecipe } from '../effects/engine/catalogue/recipes.js';
import { drawer, strings, useTree } from '../effects/engine/draw.js';
import { EFFECTS } from '../effects/index.js';
import { fromRecipe } from '../effects/engine/recipes/layers.js';
import { BLENDS, LIMITS, checkRecipe, newLayer, settingsOf } from '../effects/engine/recipes/recipe.js';
import { cleanName } from '../shared/clean-name.js';
import { Random } from '../shared/math/random.js';
import { RECIPES } from '../effects/recipes/index.js';
import { PALETTES, recolour } from '../effects/engine/recipes/palettes.js';
import { surprise } from '../effects/engine/recipes/surprise.js';
import livingRoom from '../shared/trees/living_room.js';
import naturalTree from '../shared/trees/natural.js';

const FPS = 30;
const recipe = (...layers) => ({ id: 'r-test', name: 'Test', layers });
const film = (effect, seconds, from = 20) => {
  const draw = drawer(effect, {}, 1);
  return Array.from({ length: seconds * FPS }, (_, f) => draw(from + f / FPS).flat());
};
/** As tools/check.js counts it: jumps a second for each 200 LEDs. */
const flicker = frames => ((flips(frames) / (frames.length / FPS)) * 200) / (frames[0].length / 3);

/** A layer with settings by chance, half of them at an end of their range. Colours are the caller's. */
function anyLayer(block, r, colors) {
  const layer = { block: block.id, strength: 1, ...(colors && { colors }) };
  for (const d of block.settings) {
    if (d.kind === 'choice') layer[d.key] = r.choice(d.options);
    if (d.kind === 'number') layer[d.key] = r.random() < 0.5 ? r.choice([d.min, d.max]) : numberWithin(d, r);
  }
  return { ...layer, seed: 1 + r.randrange(9999) };
}
const numberWithin = ({ min, max, step }, r) => (step === 1 ? min + r.randrange(max - min + 1) : r.uniform(min, max));
const anyColors = (r, most) =>
  Array.from(
    { length: 1 + r.randrange(most) },
    () =>
      '#' +
      Math.floor(r.random() * 2 ** 24)
        .toString(16)
        .padStart(6, '0'),
  );

for (const block of BLOCKS)
  test(`${block.id} is smooth with any settings`, () => {
    useTree(treeOf('1x100'));
    const most = block.settings.find(d => d.key === 'colors').max;
    const r = Random(11);
    for (let k = 0; k < 40; k++) {
      // Its own colours, white, and any: colours that swap places waver more than one colour that comes and goes.
      const wild = k % 4 === 3;
      let colors;
      if (k % 4 === 2) colors = ['#ffffff'];
      if (wild) colors = anyColors(r, most);
      const layer = anyLayer(block, r, colors);
      const frames = film(fromRecipe(recipe(layer)), 3, 20 + 7 * k);
      const what = JSON.stringify(layer);
      assert.ok(
        frames.every(f => proper(f, 100)),
        `bad frames: ${what}`,
      );
      // Hand-made glitter has over 100.
      let most_flicker = block.id === 'sparkle' ? 80 : 35;
      if (wild) most_flicker = 100;
      assert.ok(flicker(frames) <= most_flicker, `flickers ${flicker(frames).toFixed(1)}: ${what}`);
      assert.ok(cut(frames) <= 60, `a light of ${cut(frames)} is cut off: ${what}`);
      assert.ok(flashes(frames, FPS) <= 2.5, `flashes ${flashes(frames, FPS)} times a second: ${what}`);
    }
  });

test('the whole tree never flashes fast, whatever the layers', () => {
  useTree(treeOf('1x50'));
  const r = Random(3);
  // The worst there is: everything that comes and goes, as fast as it can, white over black.
  const FAST = {
    waves: { speed: 2, amount: 1, linger: 0.3, front: 1 },
    rings: { speed: 2, amount: 1, size: 3, fill: 1 },
  };
  const BEAT = { block: 'beat', bpm: 116, linger: 0, shape: 'whole' };
  for (let k = 0; k < 60; k++) {
    const layers = Array.from({ length: 2 + r.randrange(7) }, () => {
      const block = r.choice(Object.keys(FAST));
      return { block, ...FAST[block], ...(block === 'waves' && { direction: r.choice(['around', 'any', 'point']) }) };
    });
    if (k % 2) layers[r.randrange(layers.length)] = BEAT;
    const made = recipe(
      ...layers.map(l => ({
        ...l,
        strength: 1,
        seed: 1 + r.randrange(9999),
        ...r.choice([
          { blend: 'add', colors: ['#ffffff'] },
          { blend: 'cover', colors: ['#000000'] },
          { blend: 'mask' },
        ]),
      })),
    );
    const count = flashes(film(fromRecipe(made), 6), FPS);
    assert.ok(count <= 3, `${count} flashes a second: ${JSON.stringify(made.layers)}`);
  }
});

test('every colour a block takes gets its turn', () => {
  useTree(treeOf('1x100'));
  for (const block of BLOCKS) {
    const { max } = block.settings.find(d => d.key === 'colors');
    for (let k = 0; k < max; k++) {
      const draw = drawer(
        fromRecipe(
          recipe({
            block: block.id,
            strength: 1,
            colors: Array.from({ length: max }, (_, j) => (j === k ? '#ffffff' : '#000000')),
          }),
        ),
        {},
        1,
      );
      assert.ok(
        Array.from({ length: 150 }, (_, t) => 0.9 * t).some(t => draw(t).some(px => px[0] > 60)),
        `${block.id} never shows colour ${k + 1}`,
      );
    }
  }
});

test('blocks draw on odd trees, and nothing is left over from the tree before', () => {
  const TREES = [
    { strings: [{ points: [[1, 2, 3]] }] },
    naturalTree({ leds: [150, 60, 90], stacked: true, from: 'top' }),
    treeOf('1x50'),
    treeOf('2x250'),
  ];
  for (const block of BLOCKS) {
    const effect = fromRecipe(recipe(newLayer(block.id)));
    useTree(livingRoom);
    const before = drawer(effect, {}, 2)(12.3);
    for (const tree of TREES) {
      useTree(tree);
      strings().forEach((leds, k) =>
        [0, 7.7, 1e6].forEach(t =>
          assert.ok(proper(drawer(effect, {}, k + 1)(t).flat(), leds.length), `${block.id} at ${t} s`),
        ),
      );
    }
    useTree(livingRoom);
    assert.deepEqual(drawer(effect, {}, 2)(12.3), before, block.id);
  }
});

test('a block with its usual settings lives and has dark places', () => {
  useTree(livingRoom);
  for (const block of BLOCKS) {
    const frames = film(fromRecipe(recipe({ ...newLayer(block.id), strength: 1 })), 10);
    assert.ok(light(frames) > 2, `${block.id} is black`);
    // Windows are the only ones that stay where they are.
    assert.ok(
      movement(frames, FPS, 10) > (block.id === 'windows' ? 0.08 : 0.18),
      `${block.id} moves ${movement(frames, FPS, 10).toFixed(2)}`,
    );
    // A beat by itself lights the whole tree; it is there to be a mask.
    if (block.id !== 'beat')
      assert.ok(contrast(frames) > 0.7, `${block.id} has contrast ${contrast(frames).toFixed(2)}`);
  }
});

const LOOKS = [...RECIPES, ...Array.from({ length: 30 }, (_, k) => surprise(k + 1))];
test('recipes and surprises are bright enough, alive, and have dark places on any tree', () => {
  for (const tree of [livingRoom, treeOf('1x100'), treeOf('3x100')]) {
    useTree(tree);
    for (const made of LOOKS) {
      const draw = drawer(fromRecipe(made), {}, 1);
      const night = made.mood === 'night';
      const frames = Array.from({ length: 12 }, (_, k) => 3 + 4.7 * k).flatMap(t => [
        draw(t).flat(),
        draw(t + 1).flat(),
      ]);
      const now = { light: light(frames), contrast: contrast(frames), movement: movement(frames, 1, 2) };
      const what = `${made.id}: ${JSON.stringify(now)}`;
      assert.ok(night ? now.light > 2 && now.light < 20 : now.light > 6 && now.light < 110, what);
      assert.ok(now.contrast > 0.5, what);
      assert.ok(now.movement > (night ? 0.08 : 0.17), what);
      if (night)
        assert.ok(
          frames.every(f => f.every(v => v <= 83)),
          `${made.id} dazzles by night`,
        );
    }
  }
});
test('recipes and surprises do not flicker', () => {
  useTree(treeOf('1x120'));
  for (const made of LOOKS) assert.ok(flicker(film(fromRecipe(made), 5)) <= 25, made.id);
});

test('layers mix as they say', () => {
  useTree(treeOf('1x50'));
  const glow = { block: 'background', colors: ['#3c2814'], contrast: 0, strength: 1 };
  const white = { ...glow, colors: ['#ffffff'] };
  const draw = (...layers) => drawer(fromRecipe(recipe(...layers)), {}, 1)(9);
  const sum = frame => frame.flat().reduce((a, v) => a + v, 0);
  const alone = draw(glow);
  const dark = { block: 'rings', amount: 0, size: 0.4, strength: 1 }; // hardly any light
  assert.ok(sum(draw(glow, { ...dark, blend: 'mask' })) < 0.5 * sum(alone));
  assert.ok(sum(draw(glow, { ...dark, blend: 'multiply' })) < 0.5 * sum(alone));
  assert.ok(sum(draw(white, { ...glow, blend: 'cover' })) < sum(draw(white)));
  assert.ok(sum(draw(glow, { ...glow, blend: 'add' })) > sum(alone));
  for (const blend of BLENDS) {
    assert.deepEqual(draw(glow, { block: 'snow', blend, strength: 0 }), alone, `${blend} at strength 0`);
    assert.deepEqual(draw(glow, { block: 'snow', blend, hidden: true }), alone, `${blend}, hidden`);
    assert.deepEqual(draw({ ...glow, blend }), alone, `${blend} as the lowest`);
  }
  assert.equal(sum(draw({ ...glow, hidden: true })), 0);
});

test('a surprise is the same for the same seed, and another for another', () => {
  assert.deepEqual(surprise(12), surprise(12));
  assert.equal(new Set(Array.from({ length: 50 }, (_, k) => JSON.stringify(surprise(k).layers))).size, 50);
  for (let k = 0; k < 500; k++) assert.deepEqual(checkRecipe(surprise(k)).problems, [], `surprise ${k}`);
  assert.equal(surprise(3, 'My own').name, 'My own');
});

test('a good recipe comes back clean and complete', () => {
  const { recipe: clean, problems } = checkRecipe(
    JSON.stringify({ id: 'r-x', name: ' Mine ', layers: [{ block: 'bands', count: 5 }, { block: 'beat' }] }),
  );
  assert.deepEqual(problems, []);
  assert.equal(clean.name, 'Mine');
  assert.deepEqual(clean.layers, [{ ...newLayer('bands', 1), count: 5 }, newLayer('beat', 2)]);
  assert.deepEqual(checkRecipe(clean).recipe, clean, 'checking again changes nothing');
  clean.layers[0].colors.push('#ffffff');
  assert.notDeepEqual(newLayer('bands').colors, clean.layers[0].colors, 'nobody can change the usual values');
});

test('bad recipes are refused, and say why', () => {
  const layer = more => recipe({ block: 'bands', ...more });
  const whole = more => ({ ...layer(), ...more });
  const deep = JSON.parse('['.repeat(5000) + ']'.repeat(5000));
  const CASES = {
    not_json: ['not json', '{"id":'],
    too_long: ['x'.repeat(LIMITS.text + 1)],
    not_recipe: [null, undefined, 7, [], '"text"', () => 1, deep],
    no_layers: [recipe(), whole({ layers: undefined }), whole({ layers: { length: 1 } })],
    two_beats: [recipe({ block: 'beat' }, { block: 'snow' }, { block: 'beat', hidden: true })],
    too_many_layers: [
      recipe(...Array(LIMITS.layers + 1).fill({ block: 'snow' })),
      whole({ layers: Array(1e6).fill(0) }),
    ],
    id: [{ id: 'candles' }, { id: 'r-../../x' }, { id: 5 }].map(whole),
    name: [
      { name: '' },
      { name: 'x'.repeat(500) },
      { name: { toString: 'x' } },
      { name: '\u202e\u200b' },
      { name: '\u3164' },
      { name: '\u0301' },
    ].map(whole),
    mood: [whole({ mood: 'angry' })],
    unknown_setting: [layer({ paint: 'alert(1)' })],
    unknown_part: [
      whole({ code: 'x' }),
      JSON.parse('{"__proto__":{"a":1},"id":"r-x","name":"x","layers":[{"block":"snow"}]}'),
    ],
    not_layer: [recipe(null), recipe('bands'), recipe([]), whole({ layers: new Array(3) })],
    unknown_block: ['constructor', '__proto__', undefined, deep].map(block => recipe({ block })),
    choice: [{ blend: 'eval' }, { blend: 'constructor' }, { direction: 'sideways' }, { direction: ['up'] }].map(layer),
    yes_or_no: [layer({ hidden: 'no' })],
    number: [{ speed: '1' }, { speed: null }].map(layer),
    range: [{ speed: 99 }, { speed: -1 }, { speed: NaN }, { speed: Infinity }, { seed: 0 }, { strength: 2 }].map(layer),
    whole: [layer({ count: 2.5 })],
    colors: ['#ff0000', [], Array(7).fill('#ff0000')].map(colors => layer({ colors })),
    color: [['red'], [[255, 0, 0]], ['#ff0000;url(x)']].map(colors => layer({ colors })),
  };
  for (const [problem, inputs] of Object.entries(CASES))
    inputs.forEach((input, k) => {
      const result = checkRecipe(input);
      assert.equal(result.recipe, null, `${problem} ${k}`);
      assert.ok(
        result.problems.some(p => p.problem === problem),
        `${problem} ${k}: ${JSON.stringify(result.problems)}`,
      );
      assert.throws(() => fromRecipe(input), /not a good recipe/);
    });
  const many = checkRecipe(layer(Object.fromEntries(Array.from({ length: 1000 }, (_, k) => ['x'.repeat(900) + k, 1]))));
  // The answer to a huge input is short.
  assert.ok(many.problems.length <= LIMITS.problems);
  assert.ok(JSON.stringify(many).length < 2000);
});

test('a recipe goes into a link and comes back the same, and a bad one does not', () => {
  for (const made of [
    ...RECIPES.map(r => fromRecipe(r).defaults.recipe),
    { ...checkRecipe(surprise(5)).recipe, name: 'Őszi eső 🍂' },
  ]) {
    const link = toLink('r-new', { recipe: made });
    assert.ok(link.length < 1200, `${made.name}: ${link.length}`);
    assert.match(link, /^[\w=&-]+$/, 'nothing an address would need to change');
    assert.deepEqual(fromLink('#' + link).for({ recipe: {} }).recipe, { ...made, id: 'r-new' });
  }
  const pack = o => packRecipe({ layers: [{ block: 'snow' }], ...o });
  for (const word of ['', 'x', '%%%', 'e30', pack({ name: '' }), pack({ name: 'x', mood: 'evil' }), 'A'.repeat(1e6)])
    assert.equal(unpackRecipe(word), null, word.slice(0, 20));
  assert.deepEqual(tidy({ recipe: { layers: 'x' }, other: 1 }, { recipe: {} }), {});
});

test('a recipe is changed while it plays, and a bad change changes nothing', () => {
  useTree(treeOf('1x50'));
  const [effect, other] = RECIPES.slice(0, 2).map(fromRecipe);
  const at = params => drawer(effect, params, 1)(7);
  assert.deepEqual(at({ recipe: other.defaults.recipe }), drawer(other, {}, 1)(7));
  for (const bad of [null, 5, 'x', {}, { layers: [] }]) assert.deepEqual(at({ recipe: bad }), at({}));
});

test('a palette suits any recipe', () => {
  for (const made of [
    ...RECIPES,
    recipe(...BLOCKS.map(b => ({ block: b.id })).slice(0, 8)),
    recipe(...BLOCKS.map(b => ({ block: b.id })).slice(8)),
  ])
    for (const p of PALETTES) assert.deepEqual(checkRecipe(recolour(made, p)).problems, []);
});

test('names are plain, readable text', () => {
  for (const [given, clean] of [
    [' Két  \n szán ', 'Két szán'],
    ['\u202eevil\u202c', 'evil'],
    ['a\u200bb\u0000c', 'a b c'],
    ['e' + '\u0301'.repeat(50), '\u00e9\u0301\u0301'],
    ['🎄 fa', '🎄 fa'],
    ['\ufe0f', ''],
    [undefined, ''],
  ])
    assert.equal(cleanName(given), clean);
  const { problems } = checkRecipe(recipe({ block: '<img src=x onerror=alert(1)>' }));
  assert.ok(!/[<>=()]/.test(JSON.stringify(problems)), JSON.stringify(problems));
});

test('everything in the lab has its texts, and none is left over', async () => {
  const load = async file =>
    (await import(pathToFileURL(path.join(import.meta.dirname, '../shared/locales/en', file)).href)).default;
  const lab = await load('lab.js');
  const effects = await load('effects.js');
  const settings = BLOCKS.flatMap(b => settingsOf(b.id));
  const same = (texts, ids) => assert.deepEqual(Object.keys(texts).sort(), [...new Set(ids)].sort());
  same(
    lab.blocks,
    BLOCKS.map(b => b.id),
  );
  same(lab.blends, BLENDS);
  same(
    lab.palettes,
    PALETTES.map(p => p.id),
  );
  same(
    lab.settings,
    settings.map(d => d.key),
  );
  same(
    lab.options,
    settings.flatMap(d => (d.key !== 'blend' && d.options) || []),
  );
  const source = fs.readFileSync(path.join(import.meta.dirname, '../effects/engine/recipes/recipe.js'), 'utf8');
  same(
    lab.problems,
    [...source.matchAll(/(?:bad\(|problem: )'(\w+)'/g)].map(m => m[1]),
  );
  for (const r of RECIPES) {
    assert.equal(effects[r.id].title, r.name, r.id);
    assert.ok(effects[r.id].story, r.id);
  }
  assert.ok(!EFFECTS.some(e => e.id.startsWith('r-')), 'r- is for recipes only');
});
