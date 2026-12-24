/* Where nothing may flash: whether a show may play. What nobody has measured yet is
 * measured, which takes a moment. (The server measures what it is told, too.)
 */
import { find, isMeasuring } from '../../effects/engine/catalogue/catalogue.js';
import { flashes } from '../../effects/engine/flashing.js';
import { settings } from '../../effects/engine/catalogue/settings.js';

const MEASURED_S = 15; // how much of a show is looked at to say whether it flashes

/** Resolves to whether a show would flash. `isOwnTree`: it is shown on the tree that the page is about, and that
 * one ours are measured on. */
async function wouldFlash(show, isOwnTree) {
  if (show.id === null || isMeasuring(show.id) || show.effect.sound) return false; // to sound it is drawn softly
  const { flashes: isMarked, measured = true } = find(show.id) || {};
  const isTuned = Object.keys(show.params).length > 0;
  if (measured && isMarked) return true;
  if (measured && !isTuned && isOwnTree) return false;
  // One that does not work with these settings is for the server to refuse, with the right word.
  return flashes(show.effect, settings(show), MEASURED_S).catch(() => false);
}

export function openFlashGuard({ realTree, picture }) {
  let isMeasuringTuned = false;
  let isTunedFurther = false; // while it is measured

  const mayPlay = async show => !realTree.mustNotFlash() || !(await wouldFlash(show, picture.isOwn()));

  return {
    /** Resolves to whether a show may play. */
    mayPlay,
    get isMeasuringTuned() {
      return isMeasuringTuned;
    },
    /** Measures what is being tuned. A slider moves faster than that goes, so only the newest is measured each
     * time: `newest()` is the show as it stands. `allowed(show)` hears of every one that may play,
     * `settled(isAllowed)` of the last one. */
    async watchTuning({ newest, allowed, settled }) {
      isTunedFurther = true;
      if (isMeasuringTuned) return;
      isMeasuringTuned = true;
      while (isTunedFurther) {
        isTunedFurther = false;
        const show = newest();
        const isAllowed = await mayPlay(show);
        if (newest().id !== show.id) break; // something else was chosen meanwhile
        if (isAllowed) allowed(show);
        if (!isTunedFurther) settled(isAllowed);
      }
      isMeasuringTuned = false;
    },
  };
}
