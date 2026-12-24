/* Effects somebody wrote: files in data/effects/, picked up while it runs. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { now as clockNow } from '../shared/node/clock.js';
import { useLayout } from '../player/effects.js';
import { find } from '../server/catalogue.js';
import { openHome } from '../server/home.js';
import { openStore } from '../server/store.js';
import { flashesOf, picturesOf, withCode } from './help/own-code.js';
import { flips, light, movement, proper, treeOf } from '../tools/lib/measure.js';
import { BLOCKS } from '../effects/engine/blocks/index.js';
import { checkRecipe } from '../effects/engine/recipes/recipe.js';
import * as helpers from '../effects/helpers.js';
import { DATA, start, stop } from './help/run-server.js';
import { eventually } from './help/wait.js';

const FOLDER = path.join(DATA, 'effects');
const write = (name, text) => {
  fs.mkdirSync(FOLDER, { recursive: true });
  fs.writeFileSync(path.join(FOLDER, name), text);
};
const snow = colour => `import { placesOf, noise, bulbId, settle } from 'magic-fairy-tree';
import { faint } from './_shared.js';
export default {
  title: { en: 'Red snow', hu: 'Vörös hó' }, story: 'It \\n falls.', mood: 'night', defaults: { colour: ${colour}, pace: 2 },
  colors: (t, p) => settle(placesOf(p).map((L, i) => p.colour.map(v => v * faint * noise(bulbId(p, i), p.pace * t)))),
};
`;

test(
  'a file is an effect, a broken one disturbs nothing, and all of it survives a restart',
  { timeout: 120000 },
  async () => {
    const first = await start();
    const { post, state } = first;
    const until = (what, is) =>
      eventually(
        what,
        async () => {
          const now = await state();
          return is(now) && now;
        },
        60000,
        first.said,
      );
    await first.playing();
    assert.deepEqual((await state()).effects, []);
    assert.deepEqual((await state()).broken, []);

    write('_shared.js', 'export const faint = 0.8;\n');
    write('red_snow.js', snow('[255, 20, 0]'));
    const [one] = (await until('the effect', s => s.effects.length)).effects;
    assert.equal(one.id, 'own-red_snow');
    assert.deepEqual(one.titles, { en: 'Red snow', hu: 'Vörös hó' });
    assert.deepEqual(one.stories, { en: 'It falls.' });
    assert.equal(one.flashes, false);
    const file = await fetch(`${first.url}own-effects/${one.version}/red_snow.js`);
    assert.match(file.headers.get('content-type'), /^text\/plain/, 'no page can run it as a script');
    assert.match(await file.text(), /Vörös hó/);
    assert.equal(one.mood, 'night');
    assert.deepEqual(one.defaults, { colour: [255, 20, 0], pace: 2 });
    assert.equal((await fetch(`${first.url}own-effects/${one.version}/_shared.js`)).status, 200);
    assert.equal((await fetch(`${first.url}own-effects/0000/red_snow.js`)).status, 404);

    // On the tree, tuned, starred, and as a profile.
    const shown = await post('show', { id: one.id, params: { pace: 4, nonsense: 1 } });
    assert.equal(shown.show.id, one.id);
    assert.deepEqual(shown.show.params, { pace: 4 });
    assert.ok((await post('favourite', { id: one.id, on: true })).favourites.includes(one.id));
    const { saved } = await post('profile', { name: 'Slow', effect: one.id, params: { pace: 1 } });
    assert.match(saved, /^p-/);
    await until('it plays', () => /playing own-red_snow/.test(first.said()));

    // A broken edit: the page says where, and the tree goes on with the one before.
    write('red_snow.js', snow('[255, 20, 0]').replace('p.colour.map', 'p.color.map'));
    const broken = await until('the complaint', s => s.broken.length);
    assert.equal(broken.broken[0].file, 'red_snow.js');
    assert.equal(broken.broken[0].line, 5);
    assert.match(broken.broken[0].message, /undefined/);
    assert.equal(broken.show.id, one.id);
    assert.equal(broken.effects[0].version, one.version);
    write('endless.js', "import { placesOf } from 'magic-fairy-tree';\nconst x = ;\n");
    assert.equal(
      (await until('the other complaint', s => s.broken.length === 2)).broken.find(b => b.file === 'endless.js').line,
      2,
    );
    fs.rmSync(path.join(FOLDER, 'endless.js'));

    // A good edit goes on the tree where it is.
    write('red_snow.js', snow('[0, 20, 255]'));
    const again = await until('the new one', s => s.effects[0].version !== one.version && !s.broken.length);
    assert.equal(again.show.since, shown.show.since);
    await first.playing();
    assert.doesNotMatch(first.said(), /cannot play|error in/);

    await stop(first.server);
    const second = await start('--no-players');
    const kept = await second.state();
    // There at once.
    assert.equal(kept.show.id, one.id);
    assert.equal(kept.effects[0].version, again.effects[0].version);
    assert.deepEqual(kept.favourites, [one.id]);
    fs.rmSync(path.join(FOLDER, 'red_snow.js'));
    await eventually('it is gone', async () => !(await second.state()).effects.length);
    const gone = await second.state();
    // Something else plays.
    assert.deepEqual(gone.effects, []);
    assert.notEqual(gone.show.id, one.id);
    await stop(second.server);
  },
);

test('one that flashes only after its trial is taken off before it does, and marked', { timeout: 60000 }, async t => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'tree-late-'));
  const store = openStore(folder);
  store.write('settings', { flashing: false });
  fs.mkdirSync(path.join(folder, 'effects'));
  const late = `import { placesOf } from 'magic-fairy-tree';
export default { title: 'Late', defaults: { pace: 1 }, colors(t, p) {
  const v = t > 35 && Math.floor(8 * t) % 2 ? 230 : 40;
  return placesOf(p).map(() => [v, v, v]);
} };`;
  fs.writeFileSync(path.join(folder, 'effects', 'late.js'), late);
  const home = openHome(store, { version: '1.0.0', plays: false });
  t.after(async () => {
    await home.close();
    fs.rmSync(folder, { recursive: true, force: true });
  });
  await eventually('it passes its trial', () => find('own-late'));
  assert.equal(find('own-late').flashes, false);
  const tree = home.treeOf('1');
  const began = clockNow() - 28;
  tree.chooseShow().put('own-late', {}, { from: began });
  await eventually('something else is on', () => tree.shown().id !== 'own-late');
  assert.ok(clockNow() - began < 35, 'nobody has seen it');
  assert.equal(find('own-late').flashes, true);
  assert.equal(openStore(folder).read('own_effects')['late.js'].about.flashes, true, 'also after a restart');
});

test('no request can bring a program, and the page runs nothing that is written into it', async () => {
  const { url, server, post } = await start('--no-players');
  for (const what of ['effect', 'effects', 'own-effects'])
    assert.equal((await post(what, { file: 'x.js', text: 'export default {}' })).status, 404);
  assert.equal((await fetch(url + 'own-effects/abc/x.js', { method: 'PUT', body: 'x' })).status, 405);
  assert.match((await fetch(url)).headers.get('content-security-policy'), /; script-src 'self';/);
  await stop(server);
});

const guide = fs.readFileSync(path.join(import.meta.dirname, '..', 'AGENTS.md'), 'utf8').replaceAll('\r', '');
test('every helper has its line in the guide, and the guide names no other', () => {
  const table = guide.slice(
    guide.indexOf('### The helpers'),
    guide.indexOf('### ', guide.indexOf('### The helpers') + 5),
  );
  const named = [...table.matchAll(/^\| (.+?) \|/gm)].flatMap(([, cell]) =>
    [...cell.matchAll(/`(\w+)/g)].map(m => m[1]),
  );
  assert.deepEqual([...new Set(named)].sort(), Object.keys(helpers).sort());
});

test('the guide knows the blocks of the lab as they are, and its recipe is good', () => {
  const said = d => {
    if (d.kind === 'colors') return `\`colors\` 1–${d.max}`;
    if (d.kind === 'choice') return `\`${d.key}\` ${d.options.join(' / ')}`;
    return `\`${d.key}\` ${d.min}–${d.max} (${d.default})`;
  };
  for (const b of BLOCKS) {
    const line = `| \`${b.id}\` | ${b.settings.map(said).join(', ')} | \`${b.blend}\`, ${b.strength} |`;
    assert.ok(guide.includes(line), 'AGENTS.md needs this line: ' + line);
  }
  assert.deepEqual(checkRecipe(/```json\n([^]*?)```/.exec(guide)[1]).problems, []);
});

test('the examples in the guide are as good as it asks for', { timeout: 60000 }, async () => {
  const examples = [...guide.matchAll(/```js\n(\/\/ data\/effects\/(\w+\.js)\n[^]*?)```/g)];
  assert.equal(examples.length, 3);
  for (const tree of ['living', '1x100']) {
    useLayout(treeOf(tree));
    for (const [, text, file] of examples)
      await withCode(text, async run => {
        const frames = await picturesOf(run, 1, 5, 20 * 30);
        const [leds] = run.leds;
        assert.ok(
          frames.every(f => proper(f, leds)),
          file,
        );
        assert.ok(((flips(frames) / 20) * 200) / leds < 5, `${file} flickers`);
        assert.ok(movement(frames, 30, 15) > 0.18, `${file} moves ${movement(frames, 30, 15)}`);
        assert.ok(light(frames) > 5 && light(frames) < 50, `${file} light ${light(frames)}`);
        if (tree === 'living') assert.equal(await flashesOf(run, 10), false, file);
      });
  }
});
