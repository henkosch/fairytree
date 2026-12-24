/* The controls for the settings of an effect, made from the settings themselves:
 * colours, the tempo, and a slider for each number. For the colours of what plays
 * and for the effect editor.
 */
import { TEMPO, atTempo, colours, fromHex, limits, numbers, seeds, tempo, toHex } from '../../effects/engine/catalogue/settings.js';
import { button, el, slider } from './dom.js';
import { has, t } from './i18n.js';

/** The settings that change the picture most; the others wait under "More". */
const FIRST = [
  'count',
  'elves',
  'flies',
  'berries',
  'spots',
  'columns',
  'blobs',
  'bubbles',
  'sparklers',
  'arms',
  'seeds',
  'jelly',
  'dust',
  'sparks',
  'turns',
  'height',
  'level',
  'flicker',
  'wind',
  'size_leds',
  'burst_leds',
  'width_leds',
  'thick_leds',
  'reach_leds',
  'glow_leds',
  'halo_leds',
  'waves_leds',
  'afterglow',
];
const SHOWN = 4;
const PACE = ['bpm', 'tempo']; // the slider for the tempo changes these
const LARGEST_SEED = 9999;

/** A setting's name and unit for people: `burn_min_s` is "Shortest burning" in seconds. `kind` is 'settings' or
 * 'colours'. */
export function named(key, kind) {
  const ending = kind === 'settings' && /_(per_s|s|leds|deg)$/.exec(key)?.[1];
  const [, base, n] = /^(.*?)(?:_(\d+))?$/.exec(ending ? key.slice(0, -ending.length - 1) : key);
  const unit = ending === 'leds' && /(^|_)speed$/.test(base) ? 'leds_per_s' : ending;
  // "Arms", but "Arm 1".
  const one = `tuning.${kind}.${base}_one`;
  const text = n && has(one) ? one : `tuning.${kind}.${base}`;
  const known = has(text) ? t(text) : base.replace(/_/g, ' ');
  const Name = known[0].toUpperCase() + known.slice(1);
  const name = Name[0].toLowerCase() + Name.slice(1);
  return { name: n ? t('tuning.numbered', { Name, name, n }) : Name, unit: unit || 'none' };
}
const spoken = (value, how) => value.toLocaleString(document.documentElement.lang, how);
/** With two digits that count, or three for large numbers. */
const amount = (value, unit) =>
  t(`tuning.unit.${unit}`, { n: spoken(value, { maximumSignificantDigits: value >= 100 ? 3 : 2 }) });

const section = (key, ...children) => el('section', {}, el('h3', {}, t(key)), ...children);
/** The controls for the settings `own` of an effect, showing the values `now`.
 * `set` gets all values whenever one is changed. */
export function controls({ own, now, set }) {
  let values = now;
  function change(changes) {
    values = { ...values, ...changes };
    set(values);
  }
  function colour(key) {
    const input = el('input', { type: 'color', value: toHex(values[key]) });
    input.oninput = () => change({ [key]: fromHex(input.value) });
    return el('label', { className: 'colour' }, input, el('span', {}, named(key, 'colours').name));
  }
  function pace(times) {
    const say = value => spoken(value, { maximumFractionDigits: 2 }) + '×';
    return slider(`${t('tuning.slower')} – ${t('tuning.faster')}`, TEMPO, times, say, value =>
      change({ ...own, ...atTempo(values, own, value) }),
    );
  }
  function number(key) {
    const { name, unit } = named(key, 'settings');
    return slider(
      name,
      limits(key, own[key]),
      values[key],
      value => amount(value, unit),
      value => change({ [key]: value }),
    );
  }
  const parts = [];
  const tints = colours(own);
  const times = tempo(values, own);
  const all = numbers(own).filter(key => !PACE.includes(key));
  if (tints.length)
    parts.push(section('tuning.colours_title', el('div', { className: 'colours' }, ...tints.map(colour))));
  if (times) parts.push(section('tuning.tempo', pace(times)));
  const first = FIRST.filter(key => all.includes(key)).slice(0, SHOWN);
  const rest = all.filter(key => !first.includes(key));
  if (first.length) parts.push(section('tuning.settings_title', ...first.map(number)));
  if (rest.length) parts.push(el('details', {}, el('summary', {}, t('tuning.more')), ...rest.map(number)));
  return parts;
}
/** A button for other places and moments, if chance decides anything here, else null. `set` gets the new seeds. */
export function shuffle({ own, set }) {
  const all = seeds(own);
  if (!all.length) return null;
  const control = button(t('tuning.shuffle'), () =>
    set(Object.fromEntries(all.map(key => [key, 1 + Math.floor(Math.random() * LARGEST_SEED)]))),
  );
  control.title = t('tuning.shuffle_note');
  return control;
}
