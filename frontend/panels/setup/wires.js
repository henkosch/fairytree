/* The wires on the 3D tree while somebody sets up their lights: how they would run
 * with the answers so far.
 */
import { strings as treeStrings } from '../../../effects/engine/draw.js';
import { copyOf, pictureOf } from '../../../shared/tree-choice.js';
import { widened } from '../../../shared/trees/look.js';
import naturalTree from '../../../shared/trees/natural.js';
import { t } from '../../ui/i18n.js';
import { ledsOf } from './answers.js';

const SOON_MS = 120; // while a slider moves, a new tree not more often than this
const TINTS = [
  [255, 150, 30],
  [40, 120, 255],
  [255, 40, 120],
  [60, 255, 90],
  [190, 80, 255],
];
/** The colour of string number `i`, on the tree and in the list. */
export const tintOf = i => TINTS[i % TINTS.length];

const ROUND_S = 8; // so long a light travels along the wire
const PAUSE = 30; // LEDs until the next one starts
const TAIL = 7; // LEDs that it trails
const FAINT = 0.05; // the wire itself
const WHITE = [255, 255, 255];
/** A light travels from each string's first LED, which stays white, to its last. */
const WIRE = {
  id: 'setup-wire',
  defaults: {},
  colors(time, { string }) {
    const leds = treeStrings()[string - 1];
    const tint = tintOf(string - 1);
    const light = ((time / ROUND_S) % 1) * (leds.length + PAUSE);
    return leds.map((_, i) => {
      if (i < 2) return WHITE;
      const behind = light - i;
      const level = behind < 0 ? FAINT : FAINT + (1 - FAINT) * Math.exp(-behind / TAIL);
      return tint.map(c => Math.round(c * level));
    });
  },
};

export function openWires({ view, page }) {
  let timer = 0;
  /** While the wires are in the picture they have the screen, and their own name. */
  const guest = { name: () => t('setup.picture'), left: () => page.picture.putOwnUp() };
  const isShown = () => page.screen.isLentTo(guest);
  function putUp(answers) {
    // It looks as its owner said, or like the sample that was chosen here.
    const look = answers.sample ? copyOf(answers.sample.treeChoice).look : page.state()?.look;
    const { wound } = answers;
    const layout = naturalTree({ leds: ledsOf(answers), ...wound, smooth: wound.regular });
    const { looks } = pictureOf({ ...page.picture.shown(), tree: null }, look);
    view.setLayout(widened({ ...layout, guessed: true }, look?.width), looks);
    page.screen.borrow(guest);
    view.play(WIRE, {}, { at: view.seconds(), blend: 0.3 });
  }
  /** What was about to be shown is not wanted any more. */
  const stop = () => clearTimeout(timer);
  function giveBack() {
    stop();
    if (isShown()) page.screen.giveBack();
  }
  return {
    isShown,
    stop,
    giveBack,
    /** Shows the tree as it was answered in a moment, unless a measured one is kept. */
    show(answers) {
      stop();
      if (!answers.strings.length || answers.keep) return giveBack();
      timer = setTimeout(putUp, SOON_MS, answers);
    },
  };
}
