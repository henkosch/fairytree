/* What a recipe may be, and the check that lets one in. A recipe is plain data:
 *
 *   { id: 'r-north', name: 'North', mood: 'calm', layers: [
 *     { block: 'curtains', blend: 'add', strength: 0.9, colors: ['#00be69'], speed: 1 },
 *     ...the next layer lies on top of it
 *   ] }
 *
 * It may come from anybody, so only what is known here gets through.
 */
import { BLOCKS } from '../blocks/index.js';
import { choice, number } from '../blocks/settings.js';

/** How a layer meets the layers below it:
 * add       its light is added
 * cover     it hides them where it shines
 * multiply  it is a coloured glass in front of them, dark where it is dark
 * mask      they show only where it shines; its colours do not matter */
export const BLENDS = ['add', 'cover', 'multiply', 'mask'];
export const MOODS = ['calm', 'party', 'night'];
export const LIMITS = { layers: 8, name: 60, text: 20000, problems: 10 };
/** What every layer has besides the settings of its block. Another seed is the
 * same, arranged another way; a hidden layer is kept, but not drawn. */
const LAYER_SETTINGS = [choice('blend', BLENDS), number('strength', 0, 1, 0.05, 1), number('seed', 1, 9999, 1, 1), { key: 'hidden', kind: 'switch', default: false }];

const blockOf = id => BLOCKS.find(b => b.id === id);
/** All settings of a layer of this block, each with the value a new one starts with. */
export function settingsOf(id) {
  const block = blockOf(id);
  return [...LAYER_SETTINGS.map(d => ({ ...d, default: block[d.key] ?? d.default })), ...block.settings];
}
/** A layer as the block looks best by itself. */
export function newLayer(id, seed = 1) {
  return { block: id, ...Object.fromEntries(settingsOf(id).map(d => [d.key, structuredClone(d.default)])), seed };
}

/** The same without everything that has its usual value, to be kept or sent. */
export const compactRecipe = ({ layers, ...rest }) => ({ ...rest, layers: layers.map((layer, k) => {
  const usual = newLayer(layer.block, k + 1);
  return Object.fromEntries(Object.entries(layer).filter(([key, v]) => key === 'block' || JSON.stringify(v) !== JSON.stringify(usual[key])));
}) });

const isObject = v => typeof v === 'object' && v !== null && !Array.isArray(v);
/** What a stranger wrote, to be shown in a message: a few plain letters of it. */
const short = v => (typeof v === 'string' ? v : typeof v).slice(0, 30).replace(/[^\w-]/g, '?');

const FILLERS = /[\u115f\u1160\u2800\u3164\uffa0]/g;        // letters by the book, but blank
/** A name as people read it: no control characters, nothing invisible or that
 * turns the text around, no piles of accents. Empty if nothing is left. It is
 * still only text: a page must never take it for HTML. */
export const cleanName = v => (typeof v !== 'string' ? '' : v.slice(0, 10 * LIMITS.name).normalize('NFC').replace(FILLERS, '').replace(/[\p{C}\p{Zl}\p{Zp}]+/gu, ' ')
  .replace(/(\p{M}{2})\p{M}+/gu, '$1').replace(/\s+/g, ' ').trim()).replace(/^[\p{M}\s]+$/u, '');

/** Checks a recipe from anywhere: any value, or the text of one. Returns
 * { recipe, problems }: a clean copy with every setting filled in and no
 * problems, or null and what is wrong. A problem is { problem, layer, setting,
 * ...values }: its text is `problems.<problem>` in shared/locales/<language>/lab.js;
 * the layers count from 1. */
export function checkRecipe(input) {
  const problems = [];
  const bad = (problem, more = {}) => {
    if (problems.length < LIMITS.problems) problems.push({ problem, ...more });
  };
  const recipe = readRecipe(input, bad);
  return { recipe: problems.length ? null : recipe, problems };
}
function readRecipe(input, bad) {
  if (typeof input === 'string') {
    if (input.length > LIMITS.text) return bad('too_long', { max: LIMITS.text });
    try {
      input = JSON.parse(input);
    } catch {
      return bad('not_json');
    }
  }
  if (!isObject(input)) return bad('not_recipe');
  const { id, name, mood, layers } = input;
  if (typeof id !== 'string' || !/^r-[a-z0-9][a-z0-9_-]{0,40}$/.test(id)) bad('id');
  if (!cleanName(name) || cleanName(name).length > LIMITS.name) bad('name', { max: LIMITS.name });
  if (mood !== undefined && !MOODS.includes(mood)) bad('mood', { options: MOODS.join(', ') });
  onlyKnown(input, ['id', 'name', 'mood', 'layers'], (_, more) => bad('unknown_part', more));
  if (!Array.isArray(layers) || !layers.length) return bad('no_layers');
  if (layers.length > LIMITS.layers) return bad('too_many_layers', { max: LIMITS.layers });
  const read = Array.from(layers, (layer, k) => readLayer(layer, k, (problem, more) => bad(problem, { layer: k + 1, ...more })));
  // Beats of different tempo would add up to a tree that flashes dangerously often.
  if (read.filter(l => l?.block === 'beat').length > 1) bad('two_beats');
  return { id, name: cleanName(name), ...(mood && { mood }), layers: read };
}
function onlyKnown(object, keys, bad) {
  for (const key of Object.keys(object).slice(0, 50)) if (!keys.includes(key)) bad('unknown_setting', { setting: short(key) });
}
function readLayer(layer, k, bad) {
  if (!isObject(layer)) return bad('not_layer');
  const block = blockOf(layer.block);
  if (!block) return bad('unknown_block', { block: short(layer.block) });
  const settings = settingsOf(block.id), read = newLayer(block.id, k + 1);
  onlyKnown(layer, ['block', ...settings.map(d => d.key)], bad);
  for (const d of settings) {
    if (layer[d.key] === undefined) continue;
    const wrong = wrongWith(layer[d.key], d);
    if (wrong) bad(wrong.problem, { setting: d.key, ...wrong });
    else read[d.key] = structuredClone(layer[d.key]);
  }
  return read;
}
/** What is wrong with the value of a setting, or null. */
function wrongWith(v, d) {
  if (d.kind === 'colors') {
    if (!Array.isArray(v) || !v.length || v.length > d.max) return { problem: 'colors', max: d.max };
    return v.every(c => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c)) ? null : { problem: 'color' };
  }
  if (d.kind === 'choice') return d.options.includes(v) ? null : { problem: 'choice', options: d.options.join(', ') };
  if (d.kind === 'switch') return typeof v === 'boolean' ? null : { problem: 'yes_or_no' };
  if (typeof v !== 'number') return { problem: 'number' };
  if (!(v >= d.min && v <= d.max)) return { problem: 'range', min: d.min, max: d.max };
  return d.step === 1 && !Number.isInteger(v) ? { problem: 'whole' } : null;
}
