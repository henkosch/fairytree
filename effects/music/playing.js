/* The effect that plays to the music, and how another one takes its place. For the page
 * (frontend/panels/music/band.js) and for the server (server/music-mode.js) alike.
 */
import { drawMusic } from './index.js';

const BLEND_S = 1; // one effect into another

/** One picture of the tree on its way to another, `share` going from 0 to 1. */
export const between = (from, to, share) =>
  to.map((string, s) =>
    string.map((colour, i) => colour.map((value, c) => Math.round(from[s][i][c] + (value - from[s][i][c]) * share))),
  );

/** `effect` is the first one (index.js). Times are seconds of the music. */
export function openPlaying(effect) {
  let before = effect;
  let since = -BLEND_S;
  return {
    choose(next, time) {
      if (next === effect) return;
      before = effect;
      effect = next;
      since = time;
    },
    /** A picture of the tree in use: for each string an [r, g, b] for every LED. */
    pictures(time, sound) {
      const now = drawMusic(effect, time, sound);
      const share = (time - since) / BLEND_S;
      return share < 1 ? between(drawMusic(before, time, sound), now, Math.max(0, share)) : now;
    },
  };
}
/** r, g, b of every LED of a string, as bytes. */
export const bytesOf = string => Uint8Array.from(string.flat());
