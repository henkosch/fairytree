/* The colour that lights have of their own. They show it whenever nothing comes
 * from us: after a power cut, while our computer is frozen, when the program has
 * stopped. Often it is the brightest white, and in the middle of the night a dim
 * tree would become a floodlight. So they are given one like the pictures, as bright
 * and of the same colour: then they look as the tree did. When they are switched off
 * they get a faint one. Here is decided when, and which.
 *
 * Nobody sees it (docs/drivers.md has what was measured). All the same it is not done
 * more often than of use: some seconds after a change of the show or of the brightness,
 * and only if theirs is clearly another one. An effect that swells or wanders is
 * looked at for a minute, so it counts with its middle.
 *
 * Afterwards the lights are asked which colour they have. If it is not the one they
 * were given, it is given once more, for it may have got lost. After that not the same
 * again: some models may never say it.
 *
 * Colours are [r, g, b], 0..255 each. How much light that is, is their sum: white is
 * 765, most effects have 40 to 230 on average, and night effects at 10% have 4 to 10.
 */
import { openAverageColour } from './average-colour.js';

const FAINT = 12;                        // light that disturbs nobody at night
const CANDLELIGHT = [8, 3, 1];           // the faint colour if there is no other
const SETTLES_S = 5;                     // so long the pictures are looked at after a change, before they are believed
const LOOKED_AT_S = 60;                  // and so much of them counts
const RESTS_S = 10;                      // at least so long from one time to the next
const ANSWERED_S = 0.5;                  // what the lights say sooner after they were given one may be older than that
const TRIES = 2;                         // so often the same one is given to lights that do not say that they have it
const SHARE = 0.4, STEP = 6;             // colours differ clearly if so much of the brighter one's light is another

const lightOf = colour => colour.reduce((sum, value) => sum + value, 0);
/** The same colour, faint. */
function faint(colour) {
  const light = colour ? lightOf(colour) : 0;
  return light > 0 ? colour.map(value => (value * FAINT) / light) : CANDLELIGHT;
}
/** As bytes. Never quite dark: whoever switches the lights on in their own app wants to see that they work. */
const bytesOf = colour => (colour && lightOf(colour) >= FAINT ? colour : faint(colour)).map(Math.round);
/** Whether somebody would say that these are two colours, or one much brighter than the other. */
function differ(a, b) {
  const difference = a.reduce((sum, value, i) => sum + Math.abs(value - b[i]), 0);
  return difference > SHARE * Math.max(lightOf(a), lightOf(b)) + STEP;
}

export function openOwnColour() {
  const lately = openAverageColour();
  let said;                              // the colour they say they have; null: they cannot say it, undefined: they were silent
  let echoes = false;                    // they have said one that they were given
  let given = null;                      // the last one they were given: { colour, at, tries }, how often in vain
  let usual = null, seen_s = 0;          // the colour of the pictures since the last change, and for how long they were seen
  let steadySince = 0;

  /** Whether this one was given to them often enough. */
  const isInVain = colour => !!given && given.tries >= TRIES && !differ(given.colour, colour);
  function give(colour, t) {
    const isAgain = given && !differ(given.colour, colour);
    given = { colour, at: t, tries: isAgain ? given.tries + 1 : 1 };
    said = undefined;
    return colour;
  }
  /** Null if nobody knows. Who has never said anything of use is believed to have what it was given; who has, and
   * cannot say it any more, shows something that was chosen in its own app. */
  function theirs() {
    const isBelieved = said === undefined || !echoes;
    return said ?? (isBelieved ? given?.colour ?? null : null);
  }
  return {
    /** What the lights say they have at the time `t`, null if they cannot say it. */
    heard(colour, t) {
      if (given && t - given.at < ANSWERED_S) return;
      said = colour;
      if (!given || !colour || differ(colour, given.colour)) return;
      echoes = true;
      given.tries = 0;
    },
    /** Until `t` the pictures change, or something else than the show is seen: they say nothing about the show. */
    changing(t) {
      steadySince = Math.max(steadySince, t);
      usual = null;
      seen_s = 0;
    },
    /** A picture that the lights show from `t` on; the one before was on for `lasts_s`. */
    add(frame, t, lasts_s) {
      lately.add(frame, lasts_s);
      if (t < steadySince) return;
      const now = [0, 0, 0];
      for (let i = 0; i < frame.length; i++) now[i % 3] += (3 * frame[i]) / frame.length;
      seen_s += usual ? lasts_s : 0;
      const share = usual ? Math.min(1, lasts_s / Math.min(LOOKED_AT_S, seen_s)) : 1;
      usual = now.map((value, i) => (usual ? usual[i] + (value - usual[i]) * share : value));
    },
    /** The colour to be given to them now, null if it is not the time for that. */
    due(t) {
      if (!usual || seen_s < SETTLES_S || t < (given?.at ?? -Infinity) + RESTS_S) return null;
      const colour = bytesOf(usual), has = theirs();
      return isInVain(colour) || (has && !differ(has, colour)) ? null : give(colour, t);
    },
    /** The colour to be given to them when they are switched off, null if theirs is faint enough. */
    inTheDark(t) {
      const colour = bytesOf(faint(lately.colour())), has = said === undefined ? given?.colour : said;
      return isInVain(colour) || (has && !(lightOf(has) > 2 * FAINT)) ? null : give(colour, t);
    },
    /** What they are left with when nothing more comes from us while they are on: about what is on them. Null if
     * nothing was. */
    atTheEnd: () => (lately.colour() ? bytesOf(lately.colour()) : null),
  };
}
