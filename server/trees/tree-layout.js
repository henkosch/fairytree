/* What hangs on one tree and how it looks: its strings, where their LEDs are, and
 * what the picture of it is like. Files first, then everybody who has to know.
 *
 * Strings and their layout belong together, also those of two trees when a string
 * moves from one to the other. So other strings are a plan at first: { changes,
 * use }. Whoever has all the plans writes their changes together (writeAll in
 * storage/store.js), and calls use() of each when that worked.
 */
import { createHash } from 'node:crypto';
import { sameLights } from '../../shared/same-lights.js';
import { tidyLook } from '../../shared/trees/look.js';
import { carryOver } from './layout-points.js';

const hashOf = layout => createHash('sha256').update(JSON.stringify(layout)).digest('hex').slice(0, 8);

/**
 * store, strings          the files of the tree, and its strings (strings.js)
 * onStrings(before, now)  other strings hang on it, or the same ones in another order
 * onLayout(layout)        the LEDs are somewhere else now
 */
export function openTreeLayout({ store, strings, onStrings, onLayout }) {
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
  /** The layout to go back to. Its strings are those of now. Null if there is none. */
  function layoutBefore(next) {
    const kept = store.read('layout');
    // Wound anew by mistake? The scan panel can still go back to what was measured.
    if (next?.guessed && kept && !kept.guessed) return kept;
    return store.has('layout_before') ? store.read('layout_before') : null;
  }
  /** Other strings, with their layout or with the one there is. */
  function plan(next, itsLayout) {
    const own = strings.own(), before = layoutBefore(itsLayout);
    const changes = [store.asChange('strings', next)];
    if (itsLayout) changes.push(store.asChange('layout', itsLayout));
    if (before) changes.push(store.asChange('layout_before', carryOver(before, own, next)));
    return {
      changes,
      use() {
        strings.use(next);
        onStrings(own, next);
        lookAgain();
      },
    };
  }

  /** The same strings, but their LEDs are somewhere else. The scan panel can go back to where they were. */
  function place(next) {
    store.writeAll([store.asChange('layout_before', store.read('layout')), store.asChange('layout', next)]);
    lookAgain();
  }

  return {
    place,
    /** Where its LEDs are, as everybody was told last. */
    layout: () => layout,
    look: () => look,
    /** Says to the pages when the layout is another one, so they ask for it. */
    drawn: () => drawn,
    /** Somebody measured where its LEDs are. That stays, also while no string is set up. */
    isMeasured() {
      const kept = store.read('layout');
      return !!kept && !kept.guessed;
    },
    lookAgain,
    plan,
    /** The plan to take these strings off, null if none of them hangs here. */
    planWithout(taken) {
      const own = strings.own(), left = own.filter(string => !taken.some(other => sameLights(string, other)));
      if (left.length === own.length) return null;
      const kept = store.read('layout');
      return plan(left, kept && carryOver(kept, own, left));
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
    /** It begins as a copy of a sample ({ look, layout }, see copyOf in shared/tree-choice.js),
     * whose LEDs it has until there are real ones. */
    become(sample) {
      store.writeAll([store.asChange('look', sample.look), store.asChange('layout', sample.layout)]);
      look = tidyLook(sample.look);
      strings.use([]);
      lookAgain();
    },
  };
}
