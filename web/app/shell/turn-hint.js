/* The hint at the edge of the picture that the tree can be turned. It goes for
 * good once somebody has done it.
 */
import { byId } from '../dom.js';
import { memory } from '../storage.js';

const TURNED = 20;               // pixels

export function showTurnHint() {
  if (memory.get('lookedAround') || !byId('no3d').hidden) return;
  byId('around').hidden = false;
  let from = null;
  function move(event) {
    if (!from || Math.abs(event.clientX - from) < TURNED) return;
    removeEventListener('pointermove', move);
    byId('around').hidden = true;
    memory.set({ lookedAround: true });
  }
  byId('tree').addEventListener('pointerdown', event => {
    from = event.clientX;
  });
  addEventListener('pointerup', () => {
    from = null;
  });
  addEventListener('pointermove', move);
}
