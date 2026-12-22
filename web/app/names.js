/* What shows and groups are called: their owner's name for them, or ours. */
import { find } from './catalogue.js';
import { t } from './i18n.js';

export function titleOf(id) {
  const show = find(id);
  return id === null ? t('ui.dark') : !show ? t('ui.something_else') : show.name ?? t(`effects.${show.effect.id}.title`);
}
/** The groups that come with the program have no name of their own. */
const OURS = { favourites: 'ui.favourites', 'g-calm': 'groups.calm', 'g-party': 'groups.party', 'g-night': 'groups.night' };
export const groupName = group => group.name || (OURS[group.id] ? t(OURS[group.id]) : t('groups.nameless'));
