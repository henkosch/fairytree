/* The page's parts that need no screen. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { drawer } from '../effects/engine/draw.js';
import { FIRST, find, isMeasuring, setOwn, shows } from '../effects/engine/catalogue/catalogue.js';
import * as i18n from '../frontend/ui/i18n.js';
import * as panels from '../frontend/panels/index.js';
import { atTempo, fromLink, limits, tempo, tidy, toLink } from '../effects/engine/catalogue/settings.js';
import { growFir } from '../frontend/tree3d/fir.js';
import { fit } from '../frontend/tree3d/fit.js';
import { LIGHTS, createLight } from '../frontend/tree3d/light.js';
import { PAGE_FOLDERS } from '../server/guard.js';

const ROOT = path.join(import.meta.dirname, '..');
const all = (dir, ends) =>
  fs
    .readdirSync(dir, { withFileTypes: true, recursive: true })
    .filter(f => f.isFile() && ends.test(f.name))
    .map(f => path.join(f.parentPath, f.name))
    .filter(file => !file.includes(`${path.sep}vendor${path.sep}`));

test('the catalogue finds every show, and offers no measuring pattern', () => {
  assert.equal(find('candles').effect.id, 'candles');
  assert.equal(find('nothing_like_it'), null);
  for (const { id } of shows()) assert.ok(find(id));
  assert.ok(find('scan').measuring);
  assert.ok(isMeasuring('scan'));
  assert.ok(!isMeasuring('candles'));
  assert.ok(!isMeasuring('nothing_like_it'));
  assert.ok(!shows().some(show => show.effect.measuring || show.id === 'scan'));
});

test('a profile is its effect with other settings, also after the effect has changed', () => {
  const profile = {
    id: 'p-1',
    name: 'Mine',
    effect: 'velvet',
    params: { turns: 3, gone: 5, gold: 'red', climb_s: 1e9 },
  };
  setOwn({
    profiles: [
      profile,
      { id: 'p-2', name: 'Lost', effect: 'no_longer_there', params: {} },
      { id: 'p-3', effect: 'velvet' },
    ],
  });
  const { effect, params, name, flashes } = find('p-1');
  assert.equal(effect.id, 'velvet');
  assert.deepEqual(params, { turns: 3, climb_s: limits('climb_s', effect.defaults.climb_s).max });
  assert.equal(name, 'Mine');
  assert.equal(flashes, false);
  assert.equal(find('p-2'), null);
  assert.deepEqual(find('p-3').params, {});
  const ids = shows().map(s => s.id);
  assert.deepEqual(ids.slice(ids.indexOf('velvet'), ids.indexOf('velvet') + 3), ['velvet', 'p-1', 'p-3']);
  // Tuned back to what the effect has: that is a change to the profile.
  assert.deepEqual(tidy({ turns: effect.defaults.turns }, effect.defaults, { ...effect.defaults, ...params }), {
    turns: effect.defaults.turns,
  });
  setOwn({});
});

test('the cards begin with the showcase, and the flat versions come last', () => {
  const ids = shows().map(s => s.id);
  const at = id => ids.indexOf(id);
  assert.equal(ids[0], FIRST);
  assert.equal(find(FIRST).flashes, false);
  assert.equal(new Set(ids).size, ids.length);
  for (const id of ids.filter(one => one.endsWith('_3d')))
    if (at(id.slice(0, -3)) >= 0) assert.ok(at(id.slice(0, -3)) >= ids.length - 10, id);
  const source = fs.readFileSync(path.join(ROOT, 'effects', 'engine', 'catalogue', 'catalogue.js'), 'utf8');
  const named = [
    ...source.slice(source.indexOf('const SHOWCASE'), source.indexOf('const placeOf')).matchAll(/'([\w-]+)'/g),
  ].map(m => m[1]);
  const without = ids.filter(id => !named.includes(id));
  assert.deepEqual(without, [], 'give it a place among the cards: SHOWCASE in effects/engine/catalogue/catalogue.js');
  assert.deepEqual(named.toSorted(), ids.toSorted(), 'every built-in effect has its place, once');
});

test('every place and tool loads, and has its texts', async () => {
  globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });
  const everything = Object.fromEntries(
    ['tree', 'setup', 'scan', 'timetable', 'clips', 'broker', 'backup', 'password'].map(ability => [ability, true]),
  );
  const ids = can => [...panels.places(can), ...panels.tools(can)].map(p => p.id);
  // The groups belong to the effects, also where there is no timetable that could play them.
  assert.equal(panels.placeOf('groups'), 'effects');
  assert.deepEqual([ids(everything), ids({})].map(list => [list.includes('plan'), list.includes('groups')]), [
    [true, true],
    [false, true],
  ]);
  assert.equal(panels.places(everything).length, 4);
  assert.equal(panels.places({}).length, 3);
  // The colours are at home beside the page, and the timetable is part of the plan.
  assert.deepEqual(
    [...panels.all(everything), ...panels.all({}), 'timetable'].filter((id, k, list) => list.indexOf(id) === k).sort(),
    fs
      .readdirSync(path.join(ROOT, 'frontend', 'panels'), { withFileTypes: true })
      .filter(one => one.isDirectory())
      .map(one => one.name)
      .sort(),
  );
  for (const id of new Set([...panels.all(everything), ...panels.all({})])) {
    const { title, open } = await panels.load(id, i18n.need);
    assert.ok(i18n.has(title), id);
    assert.equal(typeof open, 'function', id);
  }
  // Every tool opens in one of the places, and only there.
  for (const { id } of panels.tools(everything))
    assert.ok(
      panels.places(everything).some(p => p.id === panels.placeOf(id)),
      id,
    );
  assert.deepEqual(['tree', 'tune', 'lab', 'mine'].map(panels.isSheet), [true, true, false, false]);
});

test('the page asks no other machine for anything', () => {
  const page = fs.readFileSync(path.join(ROOT, 'frontend', 'index.html'), 'utf8');
  for (const [, address] of page.matchAll(/<(?:script|link|img|iframe|video|source)\b[^>]*\s(?:src|href)="([^"]+)"/g))
    assert.ok(fs.existsSync(path.join(ROOT, address)), address);
  for (const file of PAGE_FOLDERS.flatMap(folder => all(path.join(ROOT, folder), /\.(js|css)$/))) {
    const code = fs.readFileSync(file, 'utf8').replace(/^ \*.*$/gm, '');
    assert.doesNotMatch(code, /(?:url\(|import\s*\(?|from\s+|fetch\(\s*)['"`]?(?:https?:)?\/\//, file);
    for (const [, address] of code.matchAll(/url\(([^)]+)\)/g))
      assert.ok(fs.existsSync(path.join(path.dirname(file), address)), address);
  }
});

test('GitHub Pages gets the same folders as the server gives out', () => {
  const workflow = fs.readFileSync(path.join(ROOT, '.github', 'workflows', 'pages.yml'), 'utf8');
  const [, copied] = /cp -r (.+) LICENSE site\//.exec(workflow);
  assert.deepEqual(copied.split(' '), PAGE_FOLDERS);
});

test('what a phone covers at its edges is asked for in one place, so a frame can say that it is nothing', () => {
  const styles = all(path.join(ROOT, 'frontend'), /\.css$/).filter(file => fs.readFileSync(file, 'utf8').includes('env(safe-'));
  assert.deepEqual(
    styles.map(file => path.basename(file)),
    ['base.css'],
  );
});

test('a setting that was renamed is still found under its old name', async () => {
  const { FORMER_NAMES, renamed } = await import('../effects/engine/former-names.js');
  const { effect } = find('aurora_3d');
  const old = { mint: [255, 0, 136], mint_s: 6, fold_s: 4.2 };
  const now = { low: [255, 0, 136], low_s: 6, fold_s: 4.2 };
  assert.deepEqual(tidy(old, effect.defaults), now, 'a saved version, or a request');
  assert.deepEqual(fromLink('#show=aurora_3d&mint=ff0088&mint_s=6&fold_s=4.2').for(effect.defaults), now, 'a link');
  assert.deepEqual(drawer(effect, old, 1)(3), drawer(effect, now, 1)(3), 'what a player gets');
  assert.deepEqual(renamed({ mint: 1, low: 2 }, effect.defaults), { low: 2 }, 'the new name wins');
  assert.deepEqual(renamed({ rose: 1 }, find('lullaby').effect.defaults), { rose: 1 }, 'it still has the old name');
  // Each leads somewhere, and an effect that still has the old name keeps it.
  const everyDefaults = shows().map(show => show.effect.defaults);
  for (const name of FORMER_NAMES)
    assert.ok(
      everyDefaults.some(
        defaults => !Object.hasOwn(defaults, name) && !Object.hasOwn(renamed({ [name]: 1 }, defaults), name),
      ),
      name,
    );
  for (const defaults of everyDefaults) assert.deepEqual(renamed(defaults, defaults), defaults);
});

test('a link carries a show with its changes, and nothing else', () => {
  const { effect } = find('aurora_3d');
  const params = { low: [255, 0, 136], fold_s: 4.2 };
  const link = toLink('aurora_3d', params);
  assert.equal(link, 'show=aurora_3d&low=ff0088&fold_s=4.2');
  assert.deepEqual(fromLink('#' + link).for(effect.defaults), params);
  assert.deepEqual(fromLink('#show=aurora_3d&low=5&fold_s=1e9&what=3&constructor=1').for(effect.defaults), {
    fold_s: limits('fold_s', effect.defaults.fold_s).max,
  });
  assert.equal(fromLink('#elsewhere'), null);
  assert.equal(link.includes('name'), false);
  assert.equal(fromLink('#' + toLink('aurora_3d', params, 'Ice & <b>fire</b>')).name, 'Ice & <b>fire</b>');
});

test('every number an effect has can go to the ends of its range', () => {
  for (const { id, effect } of shows())
    for (const [key, own] of Object.entries(effect.defaults)) {
      if (!Number.isFinite(own)) continue;
      const { min, max, step } = limits(key, own);
      assert.ok(min <= own, `${id}.${key}: ${min} .. ${own} .. ${max}`);
      assert.ok(own <= max, `${id}.${key}: ${min} .. ${own} .. ${max}`);
      assert.ok(step > 0, `${id}.${key}: ${min} .. ${own} .. ${max}`);
      assert.ok(own < 0 || min >= 0, `${id}.${key}`);
    }
});

test('a number below zero can be tuned to both sides', () => {
  const own = { lean: -0.5, drift: -2, seed: 1 };
  assert.deepEqual(
    [tidy({ lean: -0.7 }, own), tidy({ lean: 0.4 }, own), tidy({ lean: -9 }, own)],
    [{ lean: -0.7 }, { lean: 0.4 }, { lean: -1.5 }],
  );
  for (const [key, v] of Object.entries(own))
    if (key !== 'seed') {
      const { min, max, step } = limits(key, v);
      assert.ok(min <= v, key);
      assert.ok(v <= max, key);
      assert.ok(step > 0, key);
    }
});

test('the tempo changes every time and speed of an effect, and comes back', () => {
  for (const { id, effect } of shows()) {
    const own = effect.defaults;
    const now = tempo({}, own);
    if (now === null) continue;
    assert.equal(now, 1, id);
    const fast = atTempo({}, own, 2);
    assert.ok(Math.abs(tempo(fast, own) - 2) < 0.02, id);
    assert.deepEqual(atTempo(fast, own, 1), {}, id);
  }
  assert.deepEqual(atTempo({}, find('equalizer').effect.defaults, 1.5), { bpm: 177 });
  assert.deepEqual(tidy({ bpm: 118, low: 'red', cap: [1, 2] }, find('equalizer').effect.defaults), {});
});

// A tree of any size: a cone of `count` strings with `leds` LEDs each, as useTree would give it.
const cone = (count, leds, reach = 8, high = 22) =>
  Array.from({ length: count }, (one, s) =>
    Array.from({ length: leds }, (led, i) => {
      const h = (i + 0.5) / leds;
      const a = h * 30 + s;
      const r = reach * (1 - 0.9 * h);
      return { height: h, angle: a, x: r * Math.cos(a), y: r * Math.sin(a), z: h * high };
    }),
  );
for (const [count, leds, reach] of [
  [1, 50, 8],
  [5, 100, 9],
  [2, 200, 30],
  [60, 5, 8],
  [1, 1, 1],
]) {
  test(`a fir fits ${count} x ${leds} LEDs`, () => {
    const { shape, leds: placed } = fit(cone(count, leds, reach));
    assert.equal(placed.flat().length, count * leds);
    for (const p of placed.flat()) {
      // Inside the room, below the top.
      assert.ok(p.x > 0);
      assert.ok(p.z > 0);
      assert.ok(p.y >= 0.3);
      assert.ok(p.y <= shape.top);
    }
    const light = createLight();
    light.setTree(shape, placed);
    light.shine(new Float32Array(count * leds * 3).fill(1));
    const lit = light.uniforms.uC.value.filter(c => c.x > 0).length;
    assert.ok(lit > 0 && lit <= LIGHTS);

    const flat = Float32Array.from(placed.flat().flatMap(p => [p.x, p.y, p.z]));
    let needles = 0;
    // The first few pieces are enough: all are made the same way.
    let pieces = 0;
    for (const { needles: n } of growFir(shape, flat)) {
      if (n) {
        needles += n.position.length / 9;
        assert.ok(n.position.every(Number.isFinite));
        assert.ok(n.near.every(i => i < count * leds));
        assert.ok(n.nearW.every(w => Number.isFinite(w) && w >= 0));
      }
      if (++pieces > 3) break;
    }
    assert.ok(needles > 1000);
  });
}
