/* What answers for an effect: gives its pictures as bytes. It does so for ours
 * in the player (player/direct.js), and for any other behind a fence, in the
 * page (web/app/sandbox/frame.html) and on the server (player/fence.js). There
 * it lives together with code nobody has to trust, so nobody outside trusts
 * its answers either: they go through answers.js. */
import { drawer, strings, useTree } from '../effects/draw.js';
import { checkFrame } from './frame-check.js';
import { knownReason } from './reasons.js';

const LONGEST_MESSAGE = 500;
// Taken before the code comes, which may put something else in their place.
const { stringify } = JSON;

/** Answers for one effect, on the tree of that layout or on the one in use. */
export function openInside(layout) {
  if (layout) useTree(layout);
  /** How many LEDs a string has: none, if the layout does not know it. */
  const ledsOf = string => strings()[string - 1]?.length ?? 0;
  let effect = null;
  let drawings = [];                     // what draws string 1, 2, ... with the settings of the last question
  let tuned = null;                      // those settings, as text
  let second;                            // the moment being drawn

  function drawingOf(string, params) {
    const settings = stringify(params);
    if (settings !== tuned) {
      drawings = [];
      tuned = settings;
    }
    drawings[string] ??= drawer(effect, params, string);
    return drawings[string];
  }
  return {
    /** Takes what the file exports, and says as a text what that is (readEffect in answers.js). */
    take(module) {
      const made = module.default;
      const { title, story, mood, defaults, colors, forString } = Object(made);
      const isObject = !!made && typeof made === 'object' && !Array.isArray(made);
      effect = { ...made, defaults: defaults ?? {} };
      return stringify({ isObject, title, story, mood, defaults, colors: typeof colors, forString: typeof forString });
    },
    /** The bytes of `count` pictures, number `from` being the first, `fps` of them for each second:
     * r, g, b of every LED, string after string, or only those of one `string` (1, 2, ...). */
    frames({ from, count, params, fps, string }) {
      const wanted = string ? [string] : strings().map((_, k) => k + 1);
      const size = 3 * wanted.reduce((sum, n) => sum + ledsOf(n), 0);
      const bytes = new Uint8Array(size * count);
      let at = 0;
      for (let number = from; number < from + count; number++) {
        second = number / fps;
        for (const n of wanted) {
          const frame = drawingOf(n, params)(second);
          checkFrame(frame, ledsOf(n), second);
          for (const colour of frame) {
            bytes[at] = colour[0];
            bytes[at + 1] = colour[1];
            bytes[at + 2] = colour[2];
            at += 3;
          }
        }
      }
      return bytes;
    },
    /** A mistake as a text (readProblem in answers.js), with the `place` where it happened. */
    mistake(e, place) {
      const message = String(e?.message ?? e).slice(0, LONGEST_MESSAGE);
      return stringify({ message, ...knownReason(e?.known), loop: e?.loop, at: second, ...place });
    },
  };
}
