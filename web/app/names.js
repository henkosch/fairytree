/* What shows and groups are called: their owner's name for them, or ours. */
import { find } from './catalogue.js';
import { current, t } from './i18n.js';

/** What somebody wrote for some languages: ours, else English, else whatever there is. */
export const spoken = texts => texts[current()] ?? texts.en ?? Object.values(texts)[0];

export function titleOf(id) {
  const show = find(id);
  if (show?.titles) return spoken(show.titles);
  return id === null ? t('ui.dark') : !show ? t('ui.something_else') : show.name ?? t(`effects.${show.effect.id}.title`);
}
/** The groups that come with the program have no name of their own. */
const OURS = { favourites: 'ui.favourites', 'g-calm': 'groups.calm', 'g-party': 'groups.party', 'g-night': 'groups.night' };
export const groupName = group => group.name || (OURS[group.id] ? t(OURS[group.id]) : t('groups.nameless'));
