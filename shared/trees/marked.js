/* A layout told by hand, when no phone can film: for every turn of the wire
 * somebody marked the LED that is right in front. Between two marks the wire
 * goes round once, and the more LEDs that takes, the wider the tree is there.
 */
import { TAU, clamp } from '../../effects/lib/math.js';

const FRONT = TAU / 8;                 // where the page looks at the tree from

/**
 * leds       how many LEDs each string has
 * marks      for each string the LEDs in front, from its first LED on
 * clockwise  the way round from the first LED on, seen from above
 * stacked    one string above the other; else each over the whole tree
 * width      the tree's width at the bottom, for a height of 1
 */
export default function markedTree({ leds, marks, clockwise = false, stacked = false, width = 0.46 }) {
  const wires = leds.map((n, k) => wind(n, marks[k] || []));
  const widest = Math.max(...wires.flatMap(wire => [wire.radiusAt(wire.first), wire.radiusAt(wire.last)]));
  const high = 2 * widest / width, parts = stacked ? oneAboveTheOther(wires) : wires.map(() => ({ from: 0, share: 1 }));
  const placeOf = (wire, { from, share }, i) => {
    const turn = wire.turnOf(i), way = (turn - wire.first) / (turnsOf(wire) || 1);
    const angle = FRONT + TAU * turn * (clockwise ? -1 : 1), radius = wire.radiusAt(turn);
    const height = from + share * (wire.climbs ? way : 1 - way);
    return [radius * Math.cos(angle), radius * Math.sin(angle), height * high].map(v => +v.toFixed(3));
  };
  const pointsOf = (wire, k) => Array.from({ length: leds[k] }, (_, i) => placeOf(wire, parts[k], i));
  return { strings: wires.map((wire, k) => ({ points: pointsOf(wire, k) })) };
}

const turnsOf = wire => wire.last - wire.first;
/** Which part of the height each stacked wire has, { from, share }: the one with the
 * longest turns is at the bottom, and each takes as much as it has turns. */
function oneAboveTheOther(wires) {
  const whole = wires.reduce((sum, wire) => sum + turnsOf(wire), 0), parts = new Map();
  const middle = wire => wire.radiusAt((wire.first + wire.last) / 2);
  let from = 0;
  for (const wire of [...wires].sort((a, b) => middle(b) - middle(a))) {
    parts.set(wire, { from, share: turnsOf(wire) / whole });
    from += turnsOf(wire) / whole;
  }
  return wires.map(wire => parts.get(wire));
}

/** One wire of n LEDs: `turnOf` an LED (a mark is a whole number), the `first` and
 * the `last` of them, how far from the trunk a turn is, and whether it `climbs`. */
function wind(n, given) {
  const marks = given.length < 2 ? usualMarks(n, given[0] ?? 0) : given;
  const lengths = marks.slice(1).map((mark, k) => mark - marks[k]);
  const turnOf = i => {
    let k = 0;
    while (k < lengths.length - 1 && marks[k + 1] < i) k++;
    return k + (i - marks[k]) / lengths[k];
  };
  // A tree gets evenly narrower: the straight line through the lengths of the turns.
  const mean = lengths.reduce((sum, length) => sum + length, 0) / lengths.length, middle = (lengths.length - 1) / 2;
  const together = lengths.reduce((sum, length, k) => sum + (k - middle) * (length - mean), 0);
  const slope = lengths.length > 1 ? together / lengths.reduce((sum, _, k) => sum + (k - middle) ** 2, 0) : 0;
  const radiusAt = turn => clamp(mean + slope * (turn - 0.5 - middle), 0.15 * mean, 3 * mean) / TAU;
  return { turnOf, radiusAt, first: turnOf(0), last: turnOf(n - 1), climbs: slope <= 0 };
}
/** Without two marks: as most people wind it, through the one there is. */
function usualMarks(n, mark) {
  const step = Math.max(2, Math.round(n / (5 + n / 125))), marks = [];
  for (let i = mark % step; i < n; i += step) marks.push(i);
  return marks.length < 2 ? [0, Math.max(1, n - 1)] : marks;
}
