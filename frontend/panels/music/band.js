/* What plays while the page hears music: takes the sound, makes the pictures, and
 * hands them to the screen and to the real tree. It knows no buttons.
 *
 * There is no clock: the sound itself is one. Every piece of it that comes may lead to
 * the next picture, thirty in a second and for the real tree as many as its lights show,
 * and at a beat at once.
 */
import { onTree, placesOf, strings } from '../../../effects/engine/draw.js';
import { openCalming } from '../../../effects/engine/hearing/calming.js';
import { openHearing } from '../../../effects/engine/hearing/hearing.js';
import { bytesOf, openPlaying } from '../../../effects/music/playing.js';
import { measureOfPage } from '../../../effects/engine/hearing/strengths.js';

const SCREEN_FPS = 30;
const EARLY_S = 0.0055; // sound comes in pieces of a hundredth of a second: half of one too early is on time
const QUIET_S = 180; // so long without music, and it is over: the tree would stay dark for as long as the page is open

/** For the screen: soft where nothing may flash. For the real tree the server does that (server/live.js). */
function openScreen() {
  let places = null;
  let calm = null;
  let seen;
  return (pictures, time, mayFlash) => {
    if (places !== strings()) {
      places = strings();
      calm = null;
      seen = undefined;
    }
    calm = mayFlash ? null : (calm ?? openCalming(places, seen));
    seen = calm ? calm(pictures, time) : pictures;
    return seen;
  };
}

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

/** `rate` is how many samples make a second, `effect` the first one (effects/music/index.js), `mayFlash()` whether
 * anything may, and `treeFps()` how many pictures a second the real tree shows. `quiet()` is called when there has been
 * no music for a while. */
export function openBand({ rate, effect, sensitivity, mayFlash, treeFps, quiet }) {
  const hearing = openHearing({ rate });
  hearing.setSensitivity(sensitivity);
  const measure = measureOfPage(hearing.bandCount);
  const playing = openPlaying(effect);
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
    if (forTree) {
      const pictures = onTree(tree.layout, () => playing.pictures(time, sound));
      tree.send(bytesOf(pictures.flat()), time, forTree === 'beat');
    }
    if (forScreen) latest = drawForScreen(playing.pictures(time, sound), time, mayFlash());
  }
  return {
    /** What the microphone hears. */
    hear(samples) {
      hearing.hear(samples);
      draw();
      if (hearing.quiet_s > QUIET_S) quiet();
    },
    setSensitivity(value) {
      sensitivity = value;
      hearing.setSensitivity(value);
    },
    /** What the microphone has given since this was asked last, for a meter (bars.js); null if that is nothing. */
    takeSound() {
      const bands_db = hearing.takeStrongest();
      return bands_db && measure.soundOf(bands_db, sensitivity);
    },
    choose: next => playing.choose(next, hearing.time),
    /** Pictures for a real tree with this layout, as bytes; null: not any more. */
    playOn(next) {
      tree = next;
    },
    /** How loud it is now, 0 to 1, how many beats there were, and for how many seconds there has been no music. */
    heard() {
      const { counted: beatsSoFar, quiet_s } = hearing;
      return { swell: hearing.now().swell, beats: beatsSoFar, quiet_s };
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
