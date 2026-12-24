/* The last step of pictures that go with music, whoever has drawn them: a page
 * (live.js) or this server (music-mode.js). Each is shown at once (player/received.js).
 * Where nothing may flash they are made so soft that they do not, and every one is
 * looked at.
 */
import { placesOf } from '../effects/engine/draw.js';
import { openCalming } from '../effects/engine/hearing/calming.js';
import { flashWatcher } from '../effects/engine/flashing.js';

const FPS = 30;                  // the flashing rule counts so many pictures a second
/** When nothing may flash, and the picture has just got dark, it stands still before it fades: that would be one
 * flash more. */
const CALM_S = 0.8;

/** Bytes as a list of [r, g, b]. */
export const coloursOf = rgb => (
  Array.from({ length: rgb.length / 3 }, (_, i) => rgb.subarray(3 * i, 3 * i + 3))
);

/** For pictures on the tree of this layout. `mayFlash()` is the home's answer. */
export function openQuickWay({ layout, showPictures, mayFlash, clock }) {
  const places = placesOf(layout), watch = flashWatcher(places), begun = clock();
  let seen;                              // the last picture that was shown
  let calm = null;                       // makes them soft, while nothing may flash
  let dimmed = -Infinity, flashed = -Infinity;     // when the tree got dark, and when it flashed: numbers of pictures

  const numberNow = () => (clock() - begun) * FPS;
  const isLately = number => number > numberNow() - FPS;
  /** So soft that it does not flash. Some may have been lost on the way, and what comes after them would be a flash
   * although none was drawn. */
  function calmed(picture) {
    calm ??= openCalming(places, seen);
    return calm(picture.map(coloursOf), clock()).map(string => Uint8Array.from(string.flat()));
  }
  return {
    /** Shows a picture, for each string its bytes. False if it must not be seen: it is made so that this never
     * happens. */
    show(asItCame) {
      if (mayFlash()) calm = null;
      const picture = mayFlash() ? asItCame : calmed(asItCame), colours = picture.map(coloursOf), number = numberNow();
      const { flashes, score } = watch(colours, number);
      if (flashes) dimmed = number;
      if (score >= 1) flashed = number;
      if (score >= 1 && !mayFlash()) return false;
      seen = colours;
      showPictures({ parts: picture.map(rgb => ({ rgb: Buffer.from(rgb).toString('base64'), eased: true })) });
      return true;
    },
    /** Whether what was seen in the last second counts as flashing. */
    isFlashing: () => isLately(flashed),
    /** So long the last one has to stand still before it fades. */
    rest_s: () => (!mayFlash() && isLately(dimmed) ? CALM_S : 0),
  };
}
