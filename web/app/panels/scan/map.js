/* The third part: the map that the videos give, how good it is, and whether it is
 * the tree or its mirror image.
 */
import { el } from '../../ui/dom.js';
import { t } from '../../ui/i18n.js';
import { button, part, percent, row, warning } from './pieces.js';

function noteOf({ map, solving, unsolved }) {
  if (solving !== null) return t(map ? 'scan.solving_again' : 'scan.solving', { part: percent(solving) });
  if (!map) return t('scan.no_map');
  if (unsolved) return t('scan.earlier');
  return t(map.used ? 'scan.in_use' : 'scan.ready');
}
/** Whether what stands above the note says it already. `isPlaced`: it was just put on the tree. */
function isNoteNeeded({ map, solving, unsolved }, isPlaced) {
  if (solving !== null) return true;
  if (map) return !map.poor || !!unsolved;
  return !unsolved && !isPlaced;
}
/** What the colours on the 3D tree mean, and how many LEDs have each. */
const legendOf = map =>
  [
    ['scan-well', t('scan.well', { n: map.well })],
    ['scan-once', t('scan.once', { n: map.once })],
    ['scan-guessed', t('scan.guessed', { n: map.guessed })],
  ].map(([className, text]) => el('li', { className }, text));

/** `use()` puts the map on the tree, `goBack()` the one before, `look()` shows it on the 3D tree or takes it away,
 * and `settle(clockwise)` says which way the string goes. */
export function openMap({ use, goBack, look, settle }) {
  const { element, body } = part('scan.map_title');
  let clockwise = false;
  const unsolved = warning('');
  const note = el('p', { className: 'note' });
  const poor = warning(t('scan.poor'));
  const legend = el('ul', { className: 'scan-legend' });
  // In front, from the first light on: to the left is clockwise seen from above.
  const directions = row(
    button('scan.mirror_left', () => settle(true)),
    button('scan.mirror_right', () => settle(false)),
  );
  const mirror = el('div', { className: 'scan-warning', hidden: true }, el('p', {}, t('scan.mirror')), directions);
  // A wrong tap can be taken back.
  const direction = el('span', { className: 'note' });
  const undo = button('scan.mirror_undo', () => settle(!clockwise));
  const told = el('div', { className: 'row scan-told' }, direction, undo);
  const useIt = button('scan.use', use, 'plain scan-main');
  const lookAt = button('scan.look', look);
  const back = button('scan.back', goBack);
  body.append(unsolved, note, poor, legend, mirror, told, row(useIt, lookAt, back));

  return {
    element,
    /** `isShown`: the map is on the 3D tree now. */
    draw(state, { isPlaced, isShown }) {
      const { map, solving, before } = state;
      element.hidden = !map && solving === null && !before && !state.unsolved;
      unsolved.hidden = !state.unsolved || solving !== null;
      unsolved.textContent = t(state.unsolved === 'few' ? 'scan.unsolved_few' : 'scan.unsolved_failed');
      note.textContent = noteOf(state);
      note.hidden = !isNoteNeeded(state, isPlaced);
      poor.hidden = !map?.poor;
      legend.hidden = !map;
      if (map) legend.replaceChildren(...legendOf(map));
      clockwise = !!map?.clockwise;
      mirror.hidden = map?.mirror !== 'ask' || map.used;
      told.hidden = map?.mirror !== 'told';
      direction.textContent = t(clockwise ? 'scan.told_left' : 'scan.told_right');
      useIt.classList.toggle('scan-main', !map?.poor);
      useIt.hidden = !map || map.used || !mirror.hidden;
      useIt.disabled = !map || map.old;
      lookAt.hidden = !map;
      lookAt.textContent = t(isShown ? 'scan.look_away' : 'scan.look');
      back.hidden = !before;
    },
  };
}
