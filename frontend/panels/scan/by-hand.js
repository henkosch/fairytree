/* The last part: telling the map by hand, for who has no phone. It opens and closes. */
import { el } from '../../ui/dom.js';
import { t } from '../../ui/i18n.js';
import { openMarking } from './marking.js';

/** `state()` is the state of the scan. `change` and `show` as in marking.js; `lightsOut()` puts the one light out
 * that is for marking, `takeAway()` its picture on the 3D tree, and `done(isUsed)` hears that somebody ended it,
 * with whether the map is in use now. */
export function openByHand({ state, change, show, lightsOut, takeAway, done }) {
  let closeMarking = null;
  const box = el('div');
  const element = el('details', {}, el('summary', {}, t('scan.hand_title')), box);
  function close() {
    closeMarking?.();
    closeMarking = null;
  }
  element.ontoggle = () => {
    // Closed without "Done" or "Stop".
    if (closeMarking) {
      close();
      lightsOut();
      takeAway();
    }
    if (!element.open || !state()) return;
    const { leds, wound } = state();
    closeMarking = openMarking(box, {
      leds,
      wound,
      change,
      show,
      done(isUsed) {
        close();
        element.open = false;
        done(isUsed);
      },
    });
  };
  return {
    element,
    get isOpen() {
      return closeMarking !== null;
    },
    close() {
      if (closeMarking) lightsOut();
      close();
    },
  };
}
