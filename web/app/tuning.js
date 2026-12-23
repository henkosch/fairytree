/* Colours and tempo of what plays. It works on a copy of the parameters and
 * hands every change to the page, which shows it at once.
 *
 * It follows the same contract as the panels (docs/contracts/page.md, Panel).
 */
import { TEMPO, atTempo, changed, colours, fromHex, limits, numbers, seeds, settings, tempo, toHex } from '../shared/settings.js';
import { find } from '../shared/catalogue.js';
import { el, slider } from './dom.js';
import { keepChanges, oldChangesTo } from './drafts.js';
import { has } from './i18n.js';
import { titleOf } from './names.js';
import { profileBar } from './profile-bar.js';

export const title = 'tuning.title';

// The settings that change the picture most; the others wait under "More".
const FIRST = ['count', 'elves', 'flies', 'berries', 'spots', 'columns', 'blobs', 'bubbles', 'sparklers', 'arms', 'seeds', 'jelly', 'dust', 'sparks',
  'turns', 'height', 'level', 'flicker', 'wind', 'size_leds', 'burst_leds', 'width_leds', 'thick_leds', 'reach_leds', 'glow_leds', 'halo_leds', 'waves_leds', 'afterglow'];
const SHOWN = 4;

/** A setting's name and unit for people: `burn_min_s` is "Shortest burning" in seconds. */
export function named(key, kind, t) {
  const unit = kind === 'settings' && /_(per_s|s|leds|deg)$/.exec(key)?.[1], [, base, n] = /^(.*?)(?:_(\d+))?$/.exec(unit ? key.slice(0, -unit.length - 1) : key);
  const known = has(`tuning.${kind}.${base}`) ? t(`tuning.${kind}.${base}`) : base.replace(/_/g, ' ');
  const Name = known[0].toUpperCase() + known.slice(1);
  return { name: n ? t('tuning.numbered', { Name, name: Name[0].toLowerCase() + Name.slice(1), n }) : Name, unit: unit || 'none' };
}

const section = (t, key, ...children) => el('section', {}, el('h3', {}, t(key)), ...children);
/** The controls for the settings `own` of an effect, showing the values `now`.
 * `set` gets all values whenever one is changed. */
export function controls({ own, now, t, set }) {
  const parts = [], one = (key, v) => set(now = { ...now, [key]: v });
  const amount = (value, unit) => t(`tuning.unit.${unit}`, { n: value.toLocaleString(document.documentElement.lang, { maximumSignificantDigits: value >= 100 ? 3 : 2 }) });
  const tints = colours(own).map(key => {
    const input = el('input', { type: 'color', value: toHex(now[key]) });
    input.oninput = () => one(key, fromHex(input.value));
    return el('label', { className: 'colour' }, input, el('span', {}, named(key, 'colours', t).name));
  });
  if (tints.length) parts.push(section(t, 'tuning.colours_title', el('div', { className: 'colours' }, ...tints)));

  const pace = tempo(now, own);
  if (pace) parts.push(section(t, 'tuning.tempo', slider(`${t('tuning.slower')} – ${t('tuning.faster')}`, TEMPO, pace,
    v => v.toLocaleString(document.documentElement.lang, { maximumFractionDigits: 2 }) + '×', v => set(now = { ...own, ...atTempo(now, own, v) }))));

  const number = key => {
    const { name, unit } = named(key, 'settings', t);
    return slider(name, limits(key, own[key]), now[key], v => amount(v, unit), v => one(key, v));
  };
  const all = numbers(own).filter(k => k !== 'bpm' && k !== 'tempo');
  const first = FIRST.filter(k => all.includes(k)).slice(0, SHOWN), rest = all.filter(k => !first.includes(k));
  if (first.length) parts.push(section(t, 'tuning.settings_title', ...first.map(number)));
  if (rest.length) parts.push(el('details', {}, el('summary', {}, t('tuning.more')), ...rest.map(number)));
  return parts;
}
/** A button for other places and moments, if chance decides anything here: [] or [button]. `set` gets the new seeds. */
export const shuffle = ({ own, t, set }) => (seeds(own).length ? [el('button', { type: 'button', className: 'plain', textContent: t('tuning.shuffle'), title: t('tuning.shuffle_note'),
  onclick: () => set(Object.fromEntries(seeds(own).map(k => [k, 1 + Math.floor(Math.random() * 9999)]))) })] : []);

export function open(box, { connection, page, t }) {
  let show = page.show.now(), keep = null;

  function change(params) {
    show = { ...show, params };
    page.show.change(params);
    keepBar();
  }
  /** What a person sets counts from the effect's own; kept is what differs from the show's. */
  const setAll = wanted => change(changed(wanted, { ...show.effect.defaults, ...show.base }));
  /** Reset, and what can be done with a profile: only while something was tuned, or on a profile. */
  let offered = '';
  function keepBar() {
    const tuned = Object.keys(show.params).length > 0, now = `${show.id} ${tuned} ${show.name}`;
    reset.disabled = !tuned;
    // Not while somebody types a name.
    if (now === offered) return;
    offered = now;
    const next = profileBar({ connection, page, t });
    keep?.replaceWith(next);
    keep = next;
  }
  const reset = el('button', { type: 'button', className: 'plain', textContent: t('tuning.reset'), onclick: () => {
    change({});
    draw();
  } });

  function draw() {
    if (show.id === null) return box.replaceChildren(el('p', { className: 'note' }, titleOf(null)));
    const own = show.effect.defaults, now = settings(show), parts = [];
    offered = '';
    keepBar();
    // Somebody saved it anew since: then the changes from before wait until they are asked for.
    const old = !Object.keys(show.params).length && oldChangesTo(show.id);
    if (old) parts.push(el('div', { className: 'away' }, el('p', {}, t('tuning.old_changes')), el('div', { className: 'row' }, el('button', { type: 'button', className: 'plain', textContent: t('tuning.old_again'), onclick: () => {
      change(old);
      draw();
    } }), el('button', { type: 'button', className: 'plain', textContent: t('tuning.old_forget'), onclick: () => {
      keepChanges(show.id, {});
      draw();
    } }))));

    parts.push(...controls({ own, now, t, set: setAll }));
    // One made of layers has its colours in them.
    if (own.recipe) parts.push(el('p', { className: 'note' }, t('tuning.in_layers')), el('div', { className: 'row' }, el('button', { type: 'button', className: 'plain main', textContent: t('tuning.to_lab'), onclick: () => page.going.open('lab', { playing: true }) })));
    else if (!parts.length) parts.push(el('p', { className: 'note' }, t('tuning.nothing')));

    // One of ours can be looked into, and changed further, as a program.
    if (!show.name && !find(show.id)?.name && !own.recipe) parts.push(el('div', { className: 'further' }, el('span', {}, t('tuning.further')), el('button', { type: 'button', className: 'link', textContent: t('tuning.by_code'), onclick: () => page.going.open('code', { inside: show.id }) })));
    if (own.recipe) return box.replaceChildren(el('p', { className: 'playing' }, show.name || titleOf(show.id)), ...parts);
    box.replaceChildren(el('p', { className: 'playing' }, show.name || titleOf(show.id)), el('div', { className: 'row' }, keep, reset, ...shuffle({ own, t, set: chosen => setAll({ ...settings(show), ...chosen }) })), ...parts);
  }
  draw();
  // Another effect may start (the tree's favourites take turns), or somebody
  // else may tune this one: then the panel shows that.
  return page.show.watch(next => {
    show = next;
    draw();
  });
}
