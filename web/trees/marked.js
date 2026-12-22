/* A layout told by hand, when no phone can film: for every turn of the wire
 * somebody marked the LED that is right in front. Between two marks the wire
 * goes round once, and the more LEDs that takes, the wider the tree is there.
 */
import { TAU, clamp } from '../effects/lib/math.js';

const FRONT = TAU / 8;                 // where the page looks at the tree from

/**
 * leds       how many LEDs each string has
 * marks      for each string the LEDs in front, from its first LED on
 * clockwise  the way round from the first LED on, seen from above
 * stacked    one string above the other; else each over the whole tree
 * width      the tree's width at the bottom, for a height of 1
 */
export default function markedTree({ leds, marks, clockwise = false, stacked = false, width = 0.46 }) {
  const wires = leds.map((n, s) => wind(n, marks[s] || []));
  const widest = Math.max(...wires.flatMap(w => [w.reach(w.first), w.reach(w.last)])), high = 2 * widest / width;
  // Stacked: the one with the longest turns is at the bottom, and each takes as much height as it has turns.
  const whole = wires.reduce((a, w) => a + w.last - w.first, 0), floor = new Map();
  let at = 0;
  for (const w of [...wires].sort((a, b) => b.reach((b.first + b.last) / 2) - a.reach((a.first + a.last) / 2))) { floor.set(w, at); at += (w.last - w.first) / whole; }
  return { strings: wires.map((w, s) => {
    const from = stacked ? floor.get(w) : 0, share = stacked ? (w.last - w.first) / whole : 1;
    return { points: Array.from({ length: leds[s] }, (_, i) => {
      const turn = w.turn(i), u = (turn - w.first) / (w.last - w.first || 1);
      const angle = FRONT + TAU * turn * (clockwise ? -1 : 1), r = w.reach(turn), h = from + share * (w.climbs ? u : 1 - u);
      return [r * Math.cos(angle), r * Math.sin(angle), h * high].map(v => +v.toFixed(3));
    }) };
  }) };
}

/** One wire of n LEDs: the turn each LED is on (a mark is a whole number), and how far from the trunk that turn is. */
function wind(n, marks) {
  // Without two marks: as most people wind it.
  if (marks.length < 2) { const step = Math.max(2, Math.round(n / (5 + n / 125))), from = marks[0] ?? 0; marks = []; for (let i = from % step; i < n; i += step) marks.push(i); }
  if (marks.length < 2) marks = [0, Math.max(1, n - 1)];
  const last = marks.length - 1, lengths = marks.slice(1).map((m, k) => m - marks[k]);
  const turn = i => {
    let k = 0;
    while (k < last - 1 && marks[k + 1] < i) k++;
    return k + (i - marks[k]) / lengths[k];
  };
  // A tree gets evenly narrower: the straight line through the lengths of the turns.
  const count = lengths.length, mean = lengths.reduce((a, l) => a + l, 0) / count, middle = (count - 1) / 2;
  let up = 0, down = 0;
  lengths.forEach((l, k) => { up += (k - middle) * (l - mean); down += (k - middle) ** 2; });
  const slope = down ? up / down : 0, first = turn(0), end = turn(n - 1);
  return { turn, first, last: end, climbs: slope <= 0, reach: t => clamp(mean + slope * (t - 0.5 - middle), 0.15 * mean, 3 * mean) / TAU };
}
