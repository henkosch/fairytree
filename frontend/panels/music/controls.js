/* What can be chosen for the music, whoever listens: the effect, how sensitive the ear is, and which of several
 * microphones it is. */
import { MUSIC_EFFECTS } from '../../../effects/music/index.js';
import { el, slider } from '../../ui/dom.js';
import { keyed } from '../../ui/refill.js';

/** `chosen` is the id of an effect; `choose(id)` is called for another one. */
export function effectChoice(t, chosen, choose) {
  const chips = MUSIC_EFFECTS.map(({ id }) => {
    const textContent = t(`music.effects.${id}.title`);
    const chip = el('button', { type: 'button', className: 'chip', textContent, onclick: () => choose(id) });
    chip.setAttribute('aria-pressed', id === chosen);
    return chip;
  });
  const group = el('div', { className: 'choices', role: 'group' }, ...chips);
  group.setAttribute('aria-label', t('music.which'));
  const story = el('p', { className: 'note' }, t(`music.effects.${chosen}.story`));
  return [el('h3', {}, t('music.which')), group, story];
}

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
