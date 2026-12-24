/* Orders come in as fast as the broker sends them, several at once if Home Assistant brings a scene back: the effect
 * and the group that takes turns. They are done one after the other. Otherwise the second would count as chosen
 * while the first was still on its way, and undo it (playback/show-selection.js). In between everybody else gets a
 * turn, so the page answers whatever comes.
 */
import { setImmediate as breath } from 'node:timers/promises';

/** Nobody means more than that. Of what comes too fast the newest counts. */
const MOST = 100;

/** `act(order)` does one of them. It must not fail, and nobody waits for its end if that takes a while: whether an
 * effect flashes may have to be found out first, and "off" must not wait for that. */
export function openOrderQueue(act) {
  let orders = [], isBusy = false;

  async function work() {
    isBusy = true;
    while (orders.length) {
      act(orders.shift());
      await breath();
    }
    isBusy = false;
  }
  return {
    /** False if there are too many of them, and the oldest is left out. */
    add(order) {
      orders.push(order);
      const isTooMany = orders.length > MOST;
      if (isTooMany) orders.shift();
      if (!isBusy) work();
      return !isTooMany;
    },
    forget() {
      orders = [];
    },
  };
}
