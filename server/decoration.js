/* What hangs on one tree and how it looks: its strings, where their LEDs are, and
 * what the picture of it is like. Files first, then everybody who has to know.
 */
import { createHash } from 'node:crypto';
import { tidyLook } from '../web/trees/look.js';
import { carryOver, sameLights } from './places.js';

const hashOf = layout => createHash('sha256').update(JSON.stringify(layout)).digest('hex').slice(0, 8);

/**
 * store, strings          the files of the tree, and its strings (strings.js)
 * onStrings(before, now)  other strings hang on it, or the same ones in another order
 * onLayout(layout)        the LEDs are somewhere else now
 */
export function openDecoration({ store, strings, onStrings, onLayout }) {
  let layout = strings.layout(), look = tidyLook(store.read('look'));
  let drawn = hashOf(layout);

  /** After every change that may have moved an LED. */
  function lookAgain() {
    const next = strings.layout();
    if (JSON.stringify(next) === JSON.stringify(layout)) return;
    layout = next;
    drawn = hashOf(layout);
    onLayout(layout);
  }
  /** Other strings, with their layout or with the one there is. */
  function hang(next, itsLayout) {
    const before = strings.own(), kept = store.read('layout');
    store.write('strings', next);
    if (itsLayout) store.write('layout', itsLayout);
    // Wound anew by mistake? The scan panel can still go back to what was measured.
    if (itsLayout?.guessed && kept && !kept.guessed) store.write('layout_before', kept);
    strings.use(next);
    onStrings(before, next);
    lookAgain();
  }

  return {
    look: () => look,
    /** Says to the pages when the layout is another one, so they ask for it. */
    drawn: () => drawn,
    /** Somebody measured where its LEDs are. That stays, also while no string is set up. */
    isMeasured() {
      const kept = store.read('layout');
      return !!kept && !kept.guessed;
    },
    lookAgain,
    hang,
    /** Takes these strings off. False if none of them hangs here. */
    takeOff(taken) {
      const own = strings.own(), left = own.filter(string => !taken.some(other => sameLights(string, other)));
      if (left.length === own.length) return false;
      const kept = store.read('layout');
      hang(left, kept && carryOver(kept, own, left));
      return true;
    },
    /** Changes how it looks in everybody's picture. False if what is given makes no sense. */
    setLook(changes) {
      const said = tidyLook(changes);
      if (!said) return false;
      const next = { ...look, ...said };
      store.write('look', next);
      look = next;
      lookAgain();                               // the width moves the places that are only guessed
      return true;
    },
    /** It begins as a copy of a sample ({ look, layout }, see copyOf in web/shared/tree-choice.js),
     * whose LEDs it has until there are real ones. */
    become(sample) {
      store.write('look', sample.look);
      store.write('layout', sample.layout);
      look = tidyLook(sample.look);
      strings.use([]);
      lookAgain();
    },
  };
}
