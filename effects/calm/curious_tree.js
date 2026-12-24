/* The tree has a face. It sleeps and snores, yawns, opens one eye and then the other, looks around, notices
 * somebody (oh!), smiles, winks, and nods off again.
 */
import { allLeds, chanceOf, clamp, noise, paintBy, rise, shade, turnBy } from '../helpers.js';

export default {
  id: 'curious_tree',
  mood: 'calm',
  defaults: {
    nap_s: 24,                        // from one waking up to the next
    facing_deg: 120,                  // which way it looks: round the tree, and usually out of the picture of the page
    size: 17,                         // an eye, in hundredths of what is wide where the eyes are
    eyes: [125, 90, 44], pupils: [0, 0, 45], mouth: [215, 5, 12],
    needles: [1, 7, 2],               // the rest of the tree is asleep
    seed: 5,
  },
  colors(time, settings) {
    const face = faceAt(time, settings), size = settings.size / 17 * largerOnFew(), facing = (settings.facing_deg - 74) * Math.PI / 180;
    return paintBy(settings, (height, angle, place, number) => {
      const needles = shade(settings.needles, 0.6 + 0.6 * noise(settings.seed * 100 + number, time / 2.5));
      // Where on the face this light is. The tree is about 1.6 high in this measure, and gets narrower towards the top.
      const x = 0.44 * (1.06 - height) * turnBy(facing, angle) / size;
      const y = 1.55 * (height - MIDDLE) / size;
      if (Math.abs(x) > 0.5) return needles;
      return eyeAt(x, y, face, settings) ?? (isMouth(x, y, face.mouth) ? settings.mouth : needles);
    });
  },
};
const MIDDLE = 0.43;                  // the eyes are at this height
/** A face needs some lights to be one. */
const largerOnFew = () => clamp((300 / allLeds.length) ** 0.3, 1, 1.4);

// ------------------------------------------------------------------------------ how it looks
const EYE = 0.17, PUPIL = 0.078;
/** The colour of an eye at this place, or nothing if there is none. */
function eyeAt(x, y, { left, right, look, up }, { eyes, pupils }) {
  const side = Math.sign(x) || 1, open = side < 0 ? left : right, across = x - side * 1.32 * EYE;
  if (open < 0.12) return Math.abs(across) < EYE && Math.abs(y + 0.03) < 0.035 ? shade(eyes, 0.4) : null;      // only the lid
  if (Math.hypot(across / EYE, y / (1.12 * EYE * open)) >= 1) return null;
  return Math.hypot(across - 0.075 * look, y - 0.07 * up) < PUPIL ? pupils : eyes;
}
/** The upper lip bends with the smile. The lower one hangs below it, lowest in the middle. */
function isMouth(x, y, { wide, open, smile }) {
  const along = x / wide, below = 0.13 * smile * along ** 2 - 0.29 - y;
  return Math.abs(along) < 1 && below > -0.02 && below < 0.075 + open * (1 - along ** 2);
}

// ------------------------------------------------------------------------------ what it does
/** How far each eye is open, and where they look, -1 to 1. The mouth: how wide and how far open, and how much it
 * smiles, 0 to 1. No two naps are quite the same. */
function faceAt(time, { nap_s, seed }) {
  const nap = Math.floor(time / nap_s), t = 24 * (time / nap_s - nap), chance = n => chanceOf(seed + 31 * nap + n);
  const from = (start, takes_s = 0.35) => rise(t, start, start + takes_s);
  const between = (start, end, takes_s) => from(start, takes_s) * (1 - from(end, takes_s));
  const shut = (start, for_s = 0.1) => 1 - from(start, 0.09) * (1 - from(start + 0.09 + for_s, 0.14));
  const awake = 1 - from(20, 1.6), blinks = shut(6.2) * shut(6.6) * shut(12.5 + 0.8 * chance(2)), wink = shut(16.6, 0.45);
  const first = chance(1) < 0.5 ? -1 : 1, isLeftWinking = chance(3) < 0.5;
  const yawn = between(1.6, 3.4, 0.6), oh = between(13.4, 14.6, 0.3), smile = between(14.8, 19.6, 0.8);
  const snore = (1 - from(1.4) * awake) * (0.5 + 0.5 * Math.sin(2 * t));
  return {
    left: from(3, 0.9) * blinks * (isLeftWinking ? wink : 1) * awake,
    right: from(4.8, 0.5) * blinks * (isLeftWinking ? 1 : wink) * awake,
    look: first * (between(7.4, 9.4, 0.4) - between(9.4, 11.4, 0.4)),
    up: 0.8 * between(11.4, 13.2, 0.35),
    mouth: {
      wide: 0.13 + 0.07 * yawn - 0.03 * oh + 0.17 * smile,
      open: 0.03 * snore + 0.24 * yawn + 0.13 * oh + 0.07 * smile,
      smile,
    },
  };
}
