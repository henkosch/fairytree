/* What can be set, whoever listens: how sensitive the ear is, and which of several microphones it is. */
import { el, slider } from '../../ui/dom.js';
import { keyed } from '../../ui/rebuild.js';

/** A list of microphones, [{ id, text }], the first with the id '' for whichever there is; `choose(id)` is called for
 * another one. */
export function microphoneChoice(name, choices, chosen, choose) {
  const select = el('select', {}, ...choices.map(({ id, text }) => el('option', { value: id, textContent: text })));
  select.value = chosen;
  select.onchange = () => choose(select.value);
  return el('label', { className: 'field' }, el('span', {}, name), keyed('microphone', select));
}

/** -1 to 1; `set(value)` is called while it is dragged. */
export function sensitivitySlider(t, value, set) {
  const percent = now => t('lights.percent', { n: Math.round(50 + 50 * now) });
  const range = { min: -1, max: 1, step: 0.1 };
  return [
    slider(t('music.sensitivity'), range, value, percent, set),
    el('p', { className: 'note' }, t('music.sensitivity_note')),
  ];
}
