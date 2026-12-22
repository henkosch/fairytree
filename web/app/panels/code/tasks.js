/* The tasks of the tutorial. Whether one is solved is seen on the tree, not in
 * the text: every way that leads there is right. The functions here only look
 * at pictures. A picture is one row of numbers: r, g, b of the first LED, of the second ...
 */
import { turnBy } from '../../../effects/lib/math.js';

const at = (picture, i) => [picture[3 * i], picture[3 * i + 1], picture[3 * i + 2]];
const most = (picture, i) => Math.max(picture[3 * i], picture[3 * i + 1], picture[3 * i + 2]);
const mean = list => list.reduce((a, v) => a + v, 0) / (list.length || 1);
const range = (from, to, step) => Array.from({ length: Math.round((to - from) / step) }, (_, k) => from + k * step);
const each = places => places.map((_, i) => i);
/** The average colour of these LEDs. */
const colourOf = (picture, some) => [0, 1, 2].map(c => mean(some.map(i => picture[3 * i + c])));
const bright = (picture, places, least = 100) => each(places).filter(i => most(picture, i) > least);

/** How much a tree gets brighter and darker, in a minute or so: 1 is once from its darkest to its brightest. */
function changes(pictures) {
  const levels = pictures.map(p => mean(Array.from(p))), all = Math.max(...levels) - Math.min(...levels);
  return all < 1 ? 0 : levels.slice(1).reduce((sum, v, k) => sum + Math.abs(v - levels[k]), 0) / all;
}

/** For each step: at which seconds to look, and `look({ pictures, original, places, defaults })`:
 * `original` are the pictures of the step's own code at the same moments, `places` the LEDs.
 * True if the task is solved, the key of a sentence that helps, or false. */
export const TASKS = {
  1: { times: [1], look({ pictures: [picture], places }) {
    const [r, g, b] = colourOf(picture, each(places)), blue = b > 60 && b > 1.6 * g;
    return blue && r > 0.33 * b && r > 1.6 * g && r < 2 * b ? true : blue && r < 0.33 * b ? 'now_purple' : false;
  } },
  2: { times: [1], look({ pictures: [picture], places }) {
    const red = some => { const [r, g, b] = colourOf(picture, some); return r / (r + g + b || 1); };
    const top = red(each(places).filter(i => places[i][0] > 0.7)), foot = red(each(places).filter(i => places[i][0] < 0.3));
    return top > foot + 0.15 || (foot > top + 0.15 && 'swap');
  } },
  3: { times: range(0, 60, 0.5), look({ pictures, original }) {
    const pace = changes(pictures) / changes(original);
    return pace > 0.2 && pace < 0.8 ? true : pace > 1.25 && 'larger_number';
  } },
  4: { times: range(0, 40, 2), look({ pictures, original, places }) {
    const strong = list => mean(list.map(p => bright(p, places, 130).length)), now = strong(pictures), then = strong(original);
    return now > 0 && now < 0.7 * then ? true : now === 0 ? 'none_left' : now > 1.3 * then && 'larger_power';
  } },
  5: { times: [1], look({ pictures: [picture], original: [first], places }) {
    // Near the tip everything is close together, there no light is on the other side.
    const lit = bright(picture, places).filter(i => places[i][0] < 0.85);
    if (lit.some(i => lit.some(k => Math.abs(turnBy(places[i][1], places[k][1])) > 2.6))) return true;
    return lit.length > 1.4 * bright(first, places).length && 'other_side';
  } },
  6: { times: range(2, 22, 1), look({ pictures, original, places }) {
    /** How often the tree is lit where the first light was `by` seconds before. */
    const follows = by => mean(pictures.map((picture, k) => {
      const then = original[k - by], now = original[k];
      if (!then) return NaN;
      const only = bright(then, places).filter(i => most(now, i) < 45);
      return only.length ? Number(mean(only.map(i => most(picture, i))) > 55) : NaN;
    }).filter(v => !Number.isNaN(v)));
    return follows(1) > 0.7 || (follows(-1) > 0.7 && 'behind');
  } },
  7: { times: range(1, 13, 1), look({ pictures, defaults, places }) {
    const { tail } = defaults;
    if (!Array.isArray(tail)) return false;
    const long = c => Math.hypot(...c), alike = c => long(c) > 0.35 * long(tail) && c.reduce((sum, v, k) => sum + v * tail[k], 0) / (long(c) * long(tail) || 1) > 0.94;
    return mean(pictures.map(p => Number(each(places).some(i => alike(at(p, i)))))) > 0.6 || 'paint_tail';
  } },
};
/** One way to solve each: [what stands there, what it becomes]. The last step is solved by looking around. */
export const SOLUTIONS = {
  1: [['[255, 90, 8]', '[150, 0, 255]']],
  2: [['[255 * (1 - height), 0, 200 * height]', '[255 * height, 0, 200 * (1 - height)]']],
  3: [['time / 3', 'time / 6']],
  4: [['** 3', '** 6']],
  5: [['    return settle(picture);', '    glow(picture, geo(settings), onSurface(1 + 3.14, 14), 2, [255, 150, 30], 1);\n    return settle(picture);']],
  6: [['    return settle(picture);', '    const second = onSurface(0.9 * (time - 1), 3 + 20 * noise(1, (time - 1) / 4));\n    glow(picture, geo(settings), second, 1.6, [120, 20, 160], 1);\n    return settle(picture);']],
  7: [['size_leds: 1.6 }', 'size_leds: 1.6, tail: [120, 20, 160] }'], ['    return settle(picture);', '    const second = onSurface(settings.speed * (time - 1), 3 + 20 * noise(1, (time - 1) / 4));\n    glow(picture, geo(settings), second, settings.size_leds, settings.tail, 1);\n    return settle(picture);']],
};
