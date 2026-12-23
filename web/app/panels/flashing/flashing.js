/* One question: may anything flash? */
import { el, toggle } from '../../ui/dom.js';
import { refill } from '../../ui/refill.js';

export const title = 'flashing.title';

export function open(box, { connection, page, t }) {
  function draw(state) {
    if (!state) return;
    const never = state.flashing === false;
    refill(
      box,
      el('p', { className: 'lead' }, t('flashing.what')),
      toggle(t('flashing.never'), never, on =>
        connection.lights({ flashing: !on }).catch(() => box.append(el('p', { className: 'note' }, t('ui.not_saved')))),
      ),
      el('p', { className: 'note' }, t(never ? 'flashing.on' : 'flashing.off')),
    );
  }
  draw(page.state());
  return page.listen(draw);
}
