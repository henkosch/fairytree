/* The first part: the pattern in which every LED blinks its number. */
import { el } from '../../ui/dom.js';
import { t } from '../../ui/i18n.js';
import { button, part, row, warning } from './pieces.js';

/** `change(what, body)` asks the server for something, and `isOn()` says whether the pattern is on. */
export function openPattern({ change, isOn }) {
  const { element, body } = part('scan.pattern_title');
  let dim = false;
  const start = button('scan.pattern_start', () => change('pattern', { on: !isOn(), dim }));
  const note = el('p', { className: 'note' });
  const dimmer = el('input', {
    type: 'checkbox',
    onchange() {
      dim = dimmer.checked;
      if (isOn()) change('pattern', { on: true, dim });
    },
  });
  const flashes = warning(t('scan.flashes'));
  body.append(row(start, el('label', { className: 'scan-check' }, dimmer, t('scan.dim'))), note, flashes);
  return {
    element,
    /** Unless the tree `mayFlash` anyway, there is a warning that the pattern does. */
    draw({ pattern, videos, cycle_s: seconds }, mayFlash) {
      start.textContent = t(pattern ? 'scan.pattern_stop' : 'scan.pattern_start');
      start.classList.toggle('scan-main', !pattern && !videos.length);
      note.textContent = pattern ? t('scan.pattern_runs', { s: Math.ceil(seconds) }) : t('scan.pattern_note');
      flashes.hidden = mayFlash;
    },
  };
}
