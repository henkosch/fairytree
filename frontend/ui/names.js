/* What shows, trees and groups are called: their owner's name for them, or ours;
 * and names for new ones that are not taken yet. */
import { find } from '../../effects/engine/catalogue/catalogue.js';
import { current, t } from './i18n.js';

/** What somebody wrote for some languages: ours, else English, else whatever there is. */
export const spoken = texts => texts[current()] ?? texts.en ?? Object.values(texts)[0];

export function titleOf(id) {
  if (id === null) return t('ui.dark');
  const show = find(id);
  if (!show) return t('ui.something_else');
  if (show.titles) return spoken(show.titles);
  return show.name ?? t(`effects.${show.effect.id}.title`);
}
/** A tree by the name its owner gave it, or by its number. */
export function treeName(trees, id) {
  const i = trees.findIndex(tree => tree.id === id);
  return trees[i]?.name || t('ui.tree_n', { n: i + 1 });
}
/** The groups that come with the program have no name of their own. */
const OURS = {
  favourites: 'ui.favourites',
  'g-calm': 'groups.calm',
  'g-party': 'groups.party',
  'g-night': 'groups.night',
};
export const groupName = group => group.name || t(OURS[group.id] ?? 'groups.nameless');

/** `title`, or if it is taken the same with a number: "Snowfall 2". Our titles may say where a long word can
 * be parted. */
export function freeName(title, taken) {
  const whole = text => String(text).replaceAll('\u00ad', '');
  const name = whole(title);
  const names = taken.map(whole);
  const base = name.replace(/ \d+$/, '');
  let free = name;
  for (let n = 2; names.includes(free); n++) free = `${base} ${n}`;
  return free;
}
/** "2. string", or the next one that is not taken: `say(n)` makes the name. */
export function nextName(say, taken) {
  let n = taken.length + 1;
  while (taken.includes(say(n))) n++;
  return say(n);
}
