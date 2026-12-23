/* The colour that lights have of their own. They show it whenever nothing comes
 * from us: after a power cut, while our computer is frozen, when the program has
 * stopped. Often it is the brightest white, and in the middle of the night a dim
 * tree would become a floodlight. So their own colour is kept about as bright as
 * the pictures are, or darker. Here is decided when they get another one.
 *
 * Being given a colour costs them the picture for a moment: all LEDs of a Govee
 * string glow in it for about a third of a second. So it is done seldom, only if
 * theirs is clearly too bright, and when it is least seen:
 *   - not in the fade to another show. There nobody knows yet how bright that one
 *     will be, and by the timetable the fade takes 15 s.
 *   - some seconds after it, in a moment in which the picture is about as bright as
 *     it usually is. Then the tree as a whole gets neither brighter nor darker.
 *   - when the lights are switched off, after the fade: then it is dark, and there
 *     is no picture to be missed.
 * When the pictures get brighter again the darker colour stays: it dazzles nobody.
 *
 * Colours are [r, g, b], 0..255 each. How much light that is, is their sum: white is
 * 765, most effects have 40 to 230 on average, and night effects at 10% have 4 to 10.
 */
import { openAverageColour } from './average-colour.js';

const FAINT = 12;                        // light that disturbs nobody at night
const CANDLELIGHT = [8, 3, 1];           // the faint colour if there is no other
const CLEARLY = 2, FAR = 6;              // times as bright as the pictures: too bright, and so bright that it is urgent
const SETTLES_S = 5;                     // so long the pictures are looked at after a change, before they are believed
const FRAMES = 100;                      // so many count for how bright they usually are
const RESTS_S = 300;                     // from one time to the next, but
const LEAST_S = 30;                      // only so long if it is urgent. By then the lights have said what they have
const SAME = 1.1, STEP = 3;              // about as bright as usual

const lightOf = colour => colour.reduce((sum, value) => sum + value, 0);
/** The same colour, faint. */
function faint(colour) {
  const light = colour ? lightOf(colour) : 0;
  return light > 0 ? colour.map(value => (value * FAINT) / light) : CANDLELIGHT;
}
/** As bytes. Never quite dark: whoever switches the lights on in their own app wants to see that they work. */
const bytesOf = colour => (colour && lightOf(colour) >= FAINT ? colour : faint(colour)).map(Math.round);

export function openOwnColour() {
  const average = openAverageColour();
  let theirs = null;                     // the colour they have; null: nobody knows
  let usual = 0, frames = 0;             // the light of the pictures since the last change, and how many those were
  let steadySince = 0;
  let givenAt = -Infinity;

  /** Whether theirs is so many times as bright as the pictures. */
  const isBrighter = (times, light) => !theirs || lightOf(theirs) > times * Math.max(FAINT, light);
  function given(colour, t) {
    theirs = colour;
    givenAt = t;
    return colour;
  }
  return {
    /** What the lights say they have, null if they cannot say it. */
    heard(colour) {
      theirs = colour;
    },
    /** Until `t` the pictures change, or something else than the show is seen: no telling how bright it will be. */
    changing(t) {
      steadySince = Math.max(steadySince, t);
      usual = frames = 0;
    },
    /** A picture that the lights show from `t` on; the one before was on for `lasts_s`. */
    add(frame, t, lasts_s) {
      average.add(frame, lasts_s);
      if (t < steadySince) return;
      frames = Math.min(FRAMES, frames + 1);
      usual += (3 * lightOf(frame) / frame.length - usual) / frames;
    },
    /** The colour to be given to them now, null if it is not the time for that. */
    due(t) {
      const ago = t - givenAt, light = frames ? lightOf(average.colour()) : Infinity;
      const isTime = t >= steadySince + SETTLES_S && ago >= LEAST_S && light <= SAME * usual + STEP;
      if (!isTime || !isBrighter(ago < RESTS_S ? FAR : CLEARLY, usual)) return null;
      return given(bytesOf(average.colour()), t);
    },
    /** The colour to be given to them before they are switched off, null if theirs is faint enough. */
    beforeDark: t => (isBrighter(CLEARLY, 0) ? given(bytesOf(faint(average.colour())), t) : null),
    /** What they are left with when nothing more comes from us while they are on: about what is on them. Null if
     * nothing was. */
    atTheEnd: () => (average.colour() ? bytesOf(average.colour()) : null),
  };
}
