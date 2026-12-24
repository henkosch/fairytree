/* Files in data/effects that cannot be used, for whoever is writing them. More
 * than one is a line that opens.
 */
import { byId } from '../ui/dom.js';
import { has, t } from '../ui/i18n.js';

/** For what we refuse ourselves there is a text; a mistake in the program has its own words. */
function reasonOf({ reason, values, message }) {
  return reason && has(`own.${reason}`) ? t(`own.${reason}`, values) : message;
}
const placeOf = ({ file, line }) => (line ? `${file}:${line}` : file);
function sentenceFor(one) {
  const { playing, file, line } = one;
  const message = reasonOf(one);
  if (playing) return t('ui.broken_playing', { file: placeOf(one), line, message });
  return t(line ? 'ui.broken_line' : 'ui.broken', { file, line, message });
}

/** `broken` as in the state (docs/api/openapi.json). */
export function drawBrokenEffects(broken) {
  const box = byId('broken');
  const sentences = broken.map(sentenceFor);
  const all = sentences.join('\n\n');
  box.hidden = !broken.length;
  // It is read out when it changes, and may be open.
  if (box.dataset.said === all) return;
  box.dataset.said = all;
  const [first] = broken;
  byId('brokenOne').hidden = broken.length > 1;
  byId('brokenAll').hidden = broken.length < 2;
  byId('brokenOne').textContent = sentences[0] || '';
  byId('brokenFirst').textContent = first ? `${placeOf(first)}: ${reasonOf(first)}` : '';
  byId('brokenMore').textContent = t('ui.broken_more', { count: broken.length - 1 });
  byId('brokenList').textContent = all;
}
