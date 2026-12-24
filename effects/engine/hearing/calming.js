/* For a home in which nothing may flash: makes the pictures of effects that move to sound so
 * soft that they never do. A beat becomes a swell. They cannot be measured beforehand as those of
 * other effects are, for nobody knows what will be played; so every picture is looked
 * at with the rule itself (effects/engine/flashing.js) before anybody sees it.
 */
import { flashWatcher } from '../flashing.js';

const FPS = 30; // the rule counts so many pictures a second
const SOFT_S = 0.3; // how long the light takes to follow
const BRIGHTER = 0.018; // the whole tree in a thirtieth of a second; the rule allows 0.17 in five of them
const HOLDS = 0.01; // so much it follows when one flash more would be too many
const ANEW_S = 1; // further back than that is no picture shown twice, but another beginning

const asByte = value => Math.round(Math.min(255, Math.max(0, value)));

/** For the LEDs at these `places` (effects/engine/draw.js), beginning with what is seen now: `shown`, the pictures of all
 * strings, or the dark. Returns calm(pictures, seconds): the pictures of all strings
 * as they may be shown at that moment. */
export function openCalming(places, shown = places.map(string => string.map(() => [0, 0, 0]))) {
  const watch = flashWatcher(places);
  shown = shown.map(string => string.map(colour => [...colour])); // bytes would forget what is less than one step
  let before = null; // the moment of the last one
  let time = 0; // that has passed in here: it never runs backwards, though a player may step back a picture
  let flashes = 0; // in the last second

  const lightOf = pictures => {
    const all = pictures.flat();
    return all.reduce((sum, colour) => sum + Math.max(...colour) / 255, 0) / all.length;
  };
  /** How far it goes on towards the picture that is wanted, 0 to 1. */
  function shareOf(wanted, lasts_s) {
    if (flashes >= 2) return HOLDS;
    const soft = 1 - Math.exp(-lasts_s / SOFT_S);
    return Math.min(soft, (BRIGHTER * FPS * lasts_s) / Math.max(1e-6, lightOf(wanted) - lightOf(shown)));
  }
  return (wanted, seconds) => {
    const passed_s = before === null ? 1 / FPS : Math.max(0, seconds - before);
    const isAnew = before === null || seconds < before - ANEW_S;
    before = isAnew ? seconds : Math.max(before, seconds);
    time += passed_s;
    // After a gap nothing is made up for: that would be a jump.
    const share = shareOf(wanted, Math.min(2 / FPS, passed_s));
    shown = shown.map((string, s) =>
      string.map((colour, i) => colour.map((value, c) => value + (wanted[s][i][c] - value) * share)),
    );
    const pictures = shown.map(string => string.map(colour => colour.map(asByte)));
    ({ flashes } = watch(pictures, time * FPS));
    return pictures;
  };
}
