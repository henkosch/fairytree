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
import { number } from '../blocks/settings.js';

/** How a layer meets the layers below it:
 * add       its light is added
 * cover     it hides them where it shines
 * multiply  it is a coloured glass in front of them, dark where it is dark
 * mask      they show only where it shines; its colours do not matter */
export const BLENDS = ['add', 'cover', 'multiply', 'mask'];
export const MOODS = ['calm', 'party', 'night'];
export const LIMITS = { layers: 8, colors: 6, name: 60, text: 20000, problems: 10 };
/** What every layer has besides the settings of its block. Another seed is the same, arranged another way. */
export const LAYER_SETTINGS = [number('strength', 0, 1, 0.05, 1), number('seed', 1, 9999, 1, 1)];

const blockOf = id => BLOCKS.find(b => b.id === id);
/** All settings of a layer of this block, each with the value a new one starts with. */
export function settingsOf(id) {
  const block = blockOf(id);
  return [...LAYER_SETTINGS.map(d => (d.key === 'strength' ? { ...d, default: block.strength } : d)), ...block.settings];
}
/** A layer as the block looks best by itself. */
export function newLayer(id, seed = 1) {
  return { block: id, blend: blockOf(id).blend, ...Object.fromEntries(settingsOf(id).map(d => [d.key, structuredClone(d.default)])), seed };
}

const isObject = v => typeof v === 'object' && v !== null && !Array.isArray(v);
const short = v => (typeof v === 'string' ? v : typeof v).slice(0, 40);

/** Checks a recipe from anywhere: any value, or the text of one. Returns
 * { recipe, problems }: a clean copy with every setting filled in and no
 * problems, or null and what is wrong. A problem is { problem, layer, setting,
 * ...values }: its text is `problems.<problem>` in web/locales/<language>/lab.js;
 * the layers count from 1. */
export function checkRecipe(input) {
  const problems = [], bad = (problem, more = {}) => { if (problems.length < LIMITS.problems) problems.push({ problem, ...more }); };
  const recipe = readRecipe(input, bad);
  return { recipe: problems.length ? null : recipe, problems };
}
function readRecipe(input, bad) {
  if (typeof input === 'string') {
    if (input.length > LIMITS.text) return bad('too_long', { max: LIMITS.text });
    try { input = JSON.parse(input); } catch { return bad('not_json'); }
  }
  if (!isObject(input)) return bad('not_recipe');
  const { id, name, mood, layers } = input;
  if (typeof id !== 'string' || !/^r-[a-z0-9][a-z0-9_-]{0,40}$/.test(id)) bad('id');
  if (typeof name !== 'string' || !name.trim() || name.length > LIMITS.name) bad('name', { max: LIMITS.name });
  if (mood !== undefined && !MOODS.includes(mood)) bad('mood', { options: MOODS.join(', ') });
  onlyKnown(input, ['id', 'name', 'mood', 'layers'], bad);
  if (!Array.isArray(layers) || !layers.length) return bad('no_layers');
  if (layers.length > LIMITS.layers) return bad('too_many_layers', { max: LIMITS.layers });
  const read = layers.map((layer, k) => readLayer(layer, k, (problem, more) => bad(problem, { layer: k + 1, ...more })));
  return { id, name: typeof name === 'string' ? name.trim() : '', ...(mood && { mood }), layers: read };
}
function onlyKnown(object, keys, bad) {
  for (const key of Object.keys(object).slice(0, 50)) if (!keys.includes(key)) bad('unknown_setting', { setting: short(key) });
}
function readLayer(layer, k, bad) {
  if (!isObject(layer)) return bad('not_layer');
  const block = blockOf(layer.block);
  if (!block) return bad('unknown_block', { block: short(layer.block) });
  const settings = settingsOf(block.id), read = newLayer(block.id, k + 1);
  onlyKnown(layer, ['block', 'blend', 'hidden', ...settings.map(d => d.key)], bad);
  if (layer.blend !== undefined && !BLENDS.includes(layer.blend)) bad('choice', { setting: 'blend', options: BLENDS.join(', ') });
  else read.blend = layer.blend ?? read.blend;
  if (layer.hidden !== undefined && typeof layer.hidden !== 'boolean') bad('yes_or_no', { setting: 'hidden' });
  else if (layer.hidden) read.hidden = true;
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
    if (!Array.isArray(v) || !v.length || v.length > LIMITS.colors) return { problem: 'colors', max: LIMITS.colors };
    return v.every(c => typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c)) ? null : { problem: 'color' };
  }
  if (d.kind === 'choice') return d.options.includes(v) ? null : { problem: 'choice', options: d.options.join(', ') };
  if (typeof v !== 'number') return { problem: 'number' };
  if (!(v >= d.min && v <= d.max)) return { problem: 'range', min: d.min, max: d.max };
  return d.step === 1 && !Number.isInteger(v) ? { problem: 'whole' } : null;
}
