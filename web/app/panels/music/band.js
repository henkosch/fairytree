/* What plays while the page hears music: takes the sound, makes the pictures, and
 * hands them to the screen and to the real tree. It knows no buttons.
 *
 * There is no clock: the sound itself is one. Every piece of it that comes may lead to
 * the next picture, thirty in a second and for the real tree as many as its lights show,
 * and at a beat at once.
 */
import { onTree, placesOf, strings } from '../../../effects/draw.js';
import { openCalming } from '../../../music/calming.js';
import { openHearing } from '../../../music/hearing.js';
import { drawMusic } from '../../../music/index.js';

const SCREEN_FPS = 30;
const EARLY_S = 0.0055; // sound comes in pieces of a hundredth of a second: half of one too early is on time
const BLEND_S = 1; // one effect into another
const QUIET_S = 180; // so long without music, and it is over: the tree would stay dark for as long as the page is open

const mixed = (from, to, share) =>
  to.map((string, s) => string.map((colour, i) => colour.map((value, c) => Math.round(from[s][i][c] + (value - from[s][i][c]) * share))));

/** The pictures of the tree in use, one effect blending into another. */
function picturesOf({ effect, before, share }, time, sound) {
  const now = drawMusic(effect, time, sound);
  return share < 1 ? mixed(drawMusic(before, time, sound), now, share) : now;
}
/** The same for the screen: soft where nothing may flash. For the real tree the server does that (server/live.js). */
function openScreen() {
  let places = null;
  let calm = null;
  let seen;
  return (what, time, sound, mayFlash) => {
    if (places !== strings()) {
      places = strings();
      calm = null;
      seen = undefined;
    }
    const pictures = picturesOf(what, time, sound);
    calm = mayFlash ? null : (calm ?? openCalming(places, seen));
    seen = calm ? calm(pictures, time) : pictures;
    return seen;
  };
}

/** r, g, b of every LED, string after string. */
const bytesOf = pictures => Uint8Array.from(pictures.flat(2));

/** Says when it is time for another picture: '' while it is not, otherwise 'beat' or 'next'. */
function openPace() {
  let next = 0; // the second at which it is
  let beats = 0; // those that have been drawn
  return (fps, { time, counted }) => {
    const isBeat = counted > beats;
    if (!isBeat && time < next - EARLY_S) return '';
    next = (isBeat ? time : Math.max(next, time - EARLY_S)) + 1 / fps;
    beats = counted;
    return isBeat ? 'beat' : 'next';
  };
}

/** `rate` is how many samples make a second, `effect` the first one (web/music/index.js), `mayFlash()` whether
 * anything may, and `treeFps()` how many pictures a second the real tree shows. `quiet()` is called when there has been
 * no music for a while. */
export function openBand({ rate, effect, sensitivity, mayFlash, treeFps, quiet }) {
  const hearing = openHearing({ rate });
  hearing.setSensitivity(sensitivity);
  let playing = { effect, before: effect, since: -BLEND_S };
  let tree = null; // the real one: { layout, send(bytes, time, isBeat) }
  let latest = null; // the pictures for the screen
  const drawForScreen = openScreen();
  const isDueOnTree = openPace();
  const isDueOnScreen = openPace();

  function draw() {
    const { time } = hearing;
    // The real tree first: the screen shows it in its own time.
    const forTree = tree && isDueOnTree(treeFps(), hearing);
    const forScreen = isDueOnScreen(SCREEN_FPS, hearing);
    if (!forTree && !forScreen) return;
    const sound = hearing.now();
    const what = { ...playing, share: Math.min(1, (time - playing.since) / BLEND_S) };
    if (forTree) {
      const pictures = onTree(tree.layout, () => picturesOf(what, time, sound));
      tree.send(bytesOf(pictures), time, forTree === 'beat');
    }
    if (forScreen) latest = drawForScreen(what, time, sound, mayFlash());
  }
  return {
    /** What the microphone hears. */
    hear(samples) {
      hearing.hear(samples);
      draw();
      if (hearing.quiet_s > QUIET_S) quiet();
    },
    setSensitivity: hearing.setSensitivity,
    choose(next) {
      if (next !== playing.effect) playing = { effect: next, before: playing.effect, since: hearing.time };
    },
    /** Pictures for a real tree with this layout, as bytes; null: not any more. */
    playOn(next) {
      tree = next;
    },
    /** How loud it is now, 0 to 1, how many beats there were, for how many seconds there has been no music, and whether
     * there ever was. */
    heard() {
      const { counted: beatsSoFar, quiet_s, time } = hearing;
      return { swell: hearing.now().swell, beats: beatsSoFar, quiet_s, hasHeard: quiet_s < time };
    },
    /** For view.play(): what the screen shows of it. */
    onScreen: {
      id: 'music',
      defaults: {},
      colors(time, { string }) {
        const colours = latest?.[string - 1];
        // Another tree may just have been put up: the next picture is for that one.
        return colours?.length === strings()[string - 1].length ? colours : null;
      },
    },
  };
}
/** How many LEDs each string of a layout has. */
export const ledsOf = layout => placesOf(layout).map(string => string.length);
