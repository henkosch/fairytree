/* What shows and groups are called: their owner's name for them, or ours. */
import { find } from '../shared/catalogue.js';
import { current, t } from './i18n.js';

/** What somebody wrote for some languages: ours, else English, else whatever there is. */
export const spoken = texts => texts[current()] ?? texts.en ?? Object.values(texts)[0];

export function titleOf(id) {
  const show = find(id);
  if (show?.titles) return spoken(show.titles);
  return id === null ? t('ui.dark') : !show ? t('ui.something_else') : show.name ?? t(`effects.${show.effect.id}.title`);
}
/** A tree by the name its owner gave it, or by its number. */
export const treeName = (trees, id) => { const i = trees.findIndex(tree => tree.id === id); return trees[i]?.name || t('ui.tree_n', { n: i + 1 }); };
/** The groups that come with the program have no name of their own. */
const OURS = { favourites: 'ui.favourites', 'g-calm': 'groups.calm', 'g-party': 'groups.party', 'g-night': 'groups.night' };
export const groupName = group => group.name || (OURS[group.id] ? t(OURS[group.id]) : t('groups.nameless'));
