/* One question: may anything flash? */
import { el, toggle } from '../../ui/dom.js';
import { rebuild } from '../../ui/rebuild.js';

export const title = 'flashing.title';

export function open(box, { connection, page, t }) {
  const note = key => el('p', { className: 'note' }, t(key));
  function draw(state) {
    if (!state) return;
    const never = state.flashing === false;
    async function set(on) {
      try {
        await connection.lights({ flashing: !on });
      } catch (e) {
        box.append(note('ui.not_saved'));
      }
    }
    rebuild(box, () => [
      el('p', { className: 'lead' }, t('flashing.what')),
      toggle(t('flashing.never'), never, set),
      note(never ? 'flashing.on' : 'flashing.off'),
    ]);
  }
  draw(page.state());
  return page.listen(draw);
}
