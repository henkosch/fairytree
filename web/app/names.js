/* What shows are called: their owner's name for them, or ours. */
import { find } from './catalogue.js';
import { t } from './i18n.js';

export function titleOf(id) {
  const show = find(id);
  return !show ? t('ui.something_else') : show.name ?? t(`effects.${show.effect.id}.title`);
}
