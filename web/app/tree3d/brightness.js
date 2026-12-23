/* The overall brightness: it glides to a new level within a moment. */
import { factor } from '../../shared/dimmer.js';

const GLIDE_S = 0.6;
const seconds = () => performance.now() / 1000;

export function openBrightness() {
  let level = 1;
  let gliding = null; // { was, to, from }: from which level to which, and since when
  return {
    /** To a level between 0 and 1. */
    to(wanted) {
      if (wanted !== (gliding?.to ?? level)) gliding = { was: level, to: wanted, from: seconds() };
    },
    /** One step of the way. Returns whether it is on its way. */
    glide() {
      if (!gliding) return false;
      const share = Math.min(1, (seconds() - gliding.from) / GLIDE_S);
      level = gliding.was + (gliding.to - gliding.was) * share * share * (3 - 2 * share);
      if (share === 1) gliding = null;
      return true;
    },
    /** A colour as it is seen now. */
    dimmed(colour) {
      if (level >= 1) return colour;
      const by = factor(Math.max(...colour), level);
      return colour.map(value => value * by);
    },
  };
}
