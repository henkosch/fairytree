/* Effects somebody wrote: files in data/effects/, picked up while it runs. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { drawing, flashes, load, loadOwn, pointsOf } from '../player/effects.js';
import { effectsOf } from '../player/own-files.js';
import { flips, light, movement, proper, treeOf } from '../tools/measure.js';
import { BLOCKS } from '../web/effects/blocks/index.js';
import { checkRecipe } from '../web/effects/lib/recipe.js';
import * as helpers from '../web/effects/helpers.js';
import { DATA, start, stop } from './help/run-server.js';

const FOLDER = path.join(DATA, 'effects');
const write = (name, text) => {
  fs.mkdirSync(FOLDER, { recursive: true });
  fs.writeFileSync(path.join(FOLDER, name), text);
};
const snow = colour => `import { geo, noise, bulbId, settle } from 'magic-fairy-tree';
import { faint } from './_shared.js';
export default {
  title: { en: 'Red snow', hu: 'Vörös hó' }, story: 'It \\n falls.', mood: 'night', defaults: { colour: ${colour}, pace: 2 },
  colors: (t, p) => settle(geo(p).map((L, i) => p.colour.map(v => v * faint * noise(bulbId(p, i), p.pace * t)))),
};
`;

test(
  'a file is an effect, a broken one disturbs nothing, and all of it survives a restart',
  { timeout: 120000 },
  async () => {
    const first = await start();
    const { post, state } = first;
    const until = async (what, is) => {
      for (let i = 0; i < 600; i++) {
        const s = await state();
        if (is(s)) return s;
        await new Promise(r => setTimeout(r, 100));
      }
      throw new Error('waited in vain: ' + what + '\n' + first.said());
    };
    await first.playing();
    assert.deepEqual([(await state()).effects, (await state()).broken], [[], []]);

    write('_shared.js', 'export const faint = 0.8;\n');
    write('red_snow.js', snow('[255, 20, 0]'));
    let [one] = (await until('the effect', s => s.effects.length)).effects;
    assert.deepEqual(
      [one.id, one.titles, one.stories, one.flashes],
      ['own-red_snow', { en: 'Red snow', hu: 'Vörös hó' }, { en: 'It falls.' }, false],
    );
    assert.match(await (await fetch(`${first.url}own-effects/${one.version}/red_snow.js`)).text(), /Vörös hó/);
    assert.equal((await fetch(`${first.url}own-effects/${one.version}/_shared.js`)).status, 200);
    assert.equal((await fetch(`${first.url}own-effects/0000/red_snow.js`)).status, 404);

    // On the tree, tuned, starred, and as a profile.
    const shown = await post('show', { id: one.id, params: { pace: 4, nonsense: 1 } });
    assert.deepEqual([shown.show.id, shown.show.params], [one.id, { pace: 4 }]);
    assert.ok((await post('favourite', { id: one.id, on: true })).favourites.includes(one.id));
    const { saved } = await post('profile', { name: 'Slow', effect: one.id, params: { pace: 1 } });
    assert.match(saved, /^p-/);
    await until('it plays', () => /playing own-red_snow/.test(first.said()));

    // A broken edit: the page says where, and the tree goes on with the one before.
    write('red_snow.js', snow('[255, 20, 0]').replace('p.colour.map', 'p.color.map'));
    const broken = await until('the complaint', s => s.broken.length);
    assert.deepEqual([broken.broken[0].file, broken.broken[0].line], ['red_snow.js', 5]);
    assert.match(broken.broken[0].message, /undefined/);
    assert.deepEqual([broken.show.id, broken.effects[0].version], [one.id, one.version]);
    write('endless.js', "import { geo } from 'magic-fairy-tree';\nconst x = ;\n");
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
    assert.deepEqual(
      [kept.show.id, kept.effects[0].version, kept.favourites],
      [one.id, again.effects[0].version, [one.id]],
      'there at once',
    );
    fs.rmSync(path.join(FOLDER, 'red_snow.js'));
    for (let i = 0; i < 100 && (await second.state()).effects.length; i++) await new Promise(r => setTimeout(r, 100));
    const gone = await second.state();
    assert.deepEqual([gone.effects, gone.show.id === one.id], [[], false], 'something else plays');
    await stop(second.server);
  },
);

test('no request can bring a program, and the page accepts only its own import map', async () => {
  const { url, server, post } = await start('--no-players');
  for (const what of ['effect', 'effects', 'own-effects'])
    assert.equal((await post(what, { file: 'x.js', text: 'export default {}' })).status, 404);
  assert.equal((await fetch(url + 'own-effects/abc/x.js', { method: 'PUT', body: 'x' })).status, 405);
  const page = await fetch(url);
  const html = await page.text();
  const [, map] = /<script type="importmap">([^]*?)<\/script>/.exec(html);
  assert.ok(
    page.headers
      .get('content-security-policy')
      .includes(`'sha256-${createHash('sha256').update(map.replace(/\r\n/g, '\n')).digest('base64')}'`),
  );
  assert.equal(JSON.parse(map).imports['magic-fairy-tree'], './effects/helpers.js');
  assert.ok(html.indexOf('importmap') < html.indexOf('modulepreload'), 'it has to come before the first module');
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
  const said = d =>
    d.kind === 'colors'
      ? `\`colors\` 1–${d.max}`
      : d.kind === 'choice'
        ? `\`${d.key}\` ${d.options.join(' / ')}`
        : `\`${d.key}\` ${d.min}–${d.max} (${d.default})`;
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
    await load(treeOf(tree));
    for (const [, text, file] of examples) {
      const [code] = effectsOf({ [file]: text }, '/nowhere/effects');
      await loadOwn(code);
      const draw = drawing(code.id, {}, 1);
      const frames = Array.from({ length: 20 * 30 }, (_, f) => draw(5 + f / 30).flat());
      assert.ok(
        frames.every(f => proper(f, pointsOf(1))),
        file,
      );
      assert.ok(((flips(frames) / 20) * 200) / pointsOf(1) < 5, `${file} flickers`);
      assert.ok(movement(frames, 30, 15) > 0.18, `${file} moves ${movement(frames, 30, 15)}`);
      assert.ok(light(frames) > 5 && light(frames) < 50, `${file} light ${light(frames)}`);
      if (tree === 'living') assert.equal(await flashes(code.id, {}, 10), false, file);
    }
  }
});
