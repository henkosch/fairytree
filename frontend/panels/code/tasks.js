/* The tasks of the tutorial. Whether one is solved is seen on the tree, not in
 * the text: every way that leads there is right. The functions here only look
 * at pictures. A picture is one row of numbers: r, g, b of the first LED, of the second ...
 */
import { distance, turnBy } from '../../../shared/math/math.js';

const at = (picture, i) => [picture[3 * i], picture[3 * i + 1], picture[3 * i + 2]];
const most = (picture, i) => Math.max(picture[3 * i], picture[3 * i + 1], picture[3 * i + 2]);
const mean = list => list.reduce((a, v) => a + v, 0) / (list.length || 1);
const range = (from, to, step) => Array.from({ length: Math.round((to - from) / step) }, (_, k) => from + k * step);
/** A point, from what a function says about each of its axes. */
const pointOf = value => ({ x: value('x'), y: value('y'), z: value('z') });
const each = places => places.map((_, i) => i);
/** The average colour of these LEDs. */
const colourOf = (picture, some) => [0, 1, 2].map(c => mean(some.map(i => picture[3 * i + c])));
const bright = (picture, places, least = 100) => each(places).filter(i => most(picture, i) > least);
const share = (list, test) => mean(list.map(one => Number(test(one))));
/** A sentence that helps: its key, and what is named in it. */
const say = (key, values = {}) => ({ key, values });

/** How bright the tree is, picture by picture. */
const levels = pictures => pictures.map(p => mean(Array.from(p)));
/** How much a tree gets brighter and darker, in a minute or so: 1 is once from its darkest to its brightest. */
function changes(pictures) {
  const all = levels(pictures);
  const span = Math.max(...all) - Math.min(...all);
  if (span < 1) return 0;
  return all.slice(1).reduce((sum, v, k) => sum + Math.abs(v - all[k]), 0) / span;
}
/** How many times as fast as before the tree gets brighter and darker: 0.5 is half as fast. `sure`, if it takes the
 * same course. */
function pace(pictures, original) {
  const now = levels(pictures);
  const then = levels(original);
  const size = Math.max(...then) - Math.min(...then);
  // The same course at another speed? Then we know it exactly.
  let best = { off: Infinity };
  for (let speed = 0.1; speed < 1.005; speed += 0.01) {
    const off = mean(
      now.map((v, k) => {
        const x = k * speed;
        const i = Math.min(then.length - 2, Math.floor(x));
        return Math.abs(v - then[i] - (then[i + 1] - then[i]) * (x - i));
      }),
    );
    if (off < best.off) best = { off, speed };
  }
  return best.off < 0.03 * size
    ? { speed: best.speed, sure: true }
    : { speed: changes(pictures) / changes(original), sure: false };
}

/** Whether the first light is still there: how much of it still shines, on average. */
const kept = (pictures, original, places) =>
  mean(pictures.map((p, k) => share(bright(original[k], places), i => most(p, i) > 90)));
/** How well a second light follows where the first one was `by` pictures before. In light spacings:
 * how far it is from there `around` the tree and `up` and down; and which share of its light is anywhere else. */
function follows(by, { pictures, original, places }) {
  const middle = (weights, some) => {
    const all = weights.reduce((a, v) => a + v, 0);
    return all < 60 ? null : pointOf(axis => weights.reduce((sum, w, k) => sum + w * places[some[k]][axis], 0) / all);
  };
  const seen = pictures
    .map((picture, k) => {
      const then = original[k - by];
      const now = original[k];
      if (!then) return null;
      // Only where the first light is not now.
      const dark = each(places).filter(i => most(now, i) < 45);
      const there = dark.map(i => Math.max(0, most(then, i) - 25));
      const here = dark.map(i => Math.max(0, ...[0, 1, 2].map(c => picture[3 * i + c] - now[3 * i + c] - 5)));
      const wanted = middle(there, dark);
      const found = middle(here, dark);
      if (!wanted) return null;
      if (!found) return { around: Infinity, up: Infinity, beside: 1 };
      const beside = here.reduce((sum, v, m) => sum + (there[m] < 5 ? v : 0), 0) / here.reduce((a, v) => a + v, 0);
      return { around: Math.hypot(found.x - wanted.x, found.y - wanted.y), up: Math.abs(found.z - wanted.z), beside };
    })
    .filter(Boolean);
  const usual = key => seen.map(one => one[key]).sort((a, b) => a - b)[seen.length >> 1] ?? Infinity;
  const around = usual('around');
  const up = usual('up');
  const beside = usual('beside');
  return { around, up, well: around < 1 && up < 1 && beside < 0.5 };
}
/** What is missing until a second light is one second behind the first; true if nothing. */
function secondLight(all) {
  const { pictures, original, places } = all;
  const one = follows(1, all);
  if (kept(pictures, original, places) < 0.7) return say('keep_first');
  if (one.well) return true;
  if (follows(-1, all).well) return say('behind');
  if (one.around < 2.2 && one.up > 1.3) return say('height_too');
  return one.up < 1.4 && one.around > 3 && say('direction_too');
}

/** How high the light is, 0 to 1: the brightest count most, and what all of them have does not count. */
function heightOfLight(picture, places) {
  const dimmest = Math.min(...each(places).map(i => most(picture, i)));
  const weights = each(places).map(i => (most(picture, i) - dimmest) ** 2);
  return (
    weights.reduce((sum, weight, i) => sum + weight * places[i].height, 0) /
    (weights.reduce((sum, weight) => sum + weight, 0) || 1)
  );
}
/** For each step: at which seconds to look, and `look({ pictures, original, places, defaults, was })`:
 * `original` are the pictures of the step's own code at the same moments, `places` the LEDs,
 * `defaults` the settings and `was` those of the step's own code.
 * True if the task is solved, { key, values } of a sentence that helps, or false. */
export const TASKS = {
  1: {
    times: [1],
    look({ pictures: [picture], places }) {
      const purple = share(each(places), i => {
        const [r, g, b] = at(picture, i);
        return b > 60 && r > 0.33 * b && r <= 1.02 * b && g < 0.6 * b && g < r;
      });
      const [r, g, b] = colourOf(picture, each(places));
      if (purple > 0.9) return true;
      if (b > 60 && b > 1.6 * g && r < 0.33 * b) return say('now_purple');
      return b > 60 && r > b && r > 1.2 * g && b > 0.4 * r && say('now_pink');
    },
  },
  2: {
    times: [1],
    look({ pictures: [picture], places }) {
      const part = test =>
        colourOf(
          picture,
          each(places).filter(i => test(places[i].height)),
        );
      const [r1, g1, b1] = part(h => h < 0.25);
      const [r2, g2, b2] = part(h => h > 0.8);
      const blue = b1 > 60 && b1 > 1.5 * r1 && b1 > 1.6 * g1;
      const red = r2 > 60 && r2 > 1.6 * g2;
      if (blue && red && r2 > 2 * b2) return true;
      if (red && r2 > r1 + 30 && b2 > 0.5 * r2) return say('blue_above');
      return r1 > b1 && b2 > r2 && say('swap');
    },
  },
  3: {
    times: range(0, 60, 0.5),
    look({ pictures, original }) {
      const { speed, sure } = pace(pictures, original);
      if (sure ? speed > 0.44 && speed < 0.56 : speed > 0.3 && speed < 0.7) return true;
      return speed > 1.15 ? say('larger_number') : sure && speed < 0.95 && say('twice_three');
    },
  },
  4: {
    times: range(0, 40, 2),
    look({ pictures, original, places }) {
      const strong = list => mean(list.map(p => bright(p, places, 130).length));
      const now = strong(pictures) / strong(original);
      if (now === 0) return say('none_left');
      if (now < 0.7) return true;
      return now > 1.15 ? say('larger_power') : now < 0.92 && say('more_power');
    },
  },
  5: {
    times: [1],
    look({ pictures: [picture], original: [first], places }) {
      if (kept([picture], [first], places) < 0.7) return say('keep_first');
      // Near the tip everything is close together, there no light is on the other side.
      const low = each(places).filter(i => places[i].height < 0.85);
      const lit = bright(first, places).filter(i => low.includes(i));
      const centre = list => pointOf(axis => mean(list.map(i => places[i][axis])));
      const dark = low.filter(i => most(first, i) < 45);
      const fresh = dark.filter(i => most(picture, i) > most(first, i) + 40);
      // Light nearly everywhere is another background, not a light.
      if (!fresh.length || fresh.length > 0.8 * dark.length) return false;
      const { x, y } = centre(lit);
      const off = fresh.map(i => Math.abs(turnBy(places[i].angle, Math.atan2(y, x))));
      if (fresh.length < 0.4 * dark.length && share(off, v => v > 1.6) > 0.7 && off.some(v => v > 2.6)) return true;
      const from = centre(lit);
      const to = centre(fresh);
      return distance(from, to) > 4 ? say('other_side') : say('one_light');
    },
  },
  6: { times: range(2, 22, 1), look: secondLight },
  7: {
    times: range(1, 13, 1),
    look(all) {
      const { pictures, defaults, was, places } = all;
      const colours = Object.keys(defaults).filter(name => Array.isArray(defaults[name]) && !Object.hasOwn(was, name));
      const second = secondLight(all);
      if (!colours.length) return second === true && say('to_defaults');
      const long = c => Math.hypot(...c);
      const alike = (c, to) =>
        long(c) > 0.35 * long(to) && c.reduce((sum, v, k) => sum + v * to[k], 0) / (long(c) * long(to) || 1) > 0.94;
      const name = colours.find(
        one => share(pictures, p => each(places).some(i => alike(at(p, i), defaults[one]))) > 0.6,
      );
      return !name ? say('paint_it', { name: colours[0] }) : second;
    },
  },
  8: {
    // At the very beginning the wave is where it begins, however fast it is.
    times: [0],
    look({ pictures: [picture], original: [first], places }) {
      const now = heightOfLight(picture, places);
      return now > 0.75 || (now > heightOfLight(first, places) + 0.1 && say('to_the_top'));
    },
  },
};
const END = '    return settle(picture);';
/** These lines come before one that stands there. */
const before = (line, ...more) => [line, [...more.map(one => '    ' + one), line].join('\n')];
/** One way to solve each: [what stands there, what it becomes]. The last step is solved by looking around. */
export const SOLUTIONS = {
  1: [['[255, 90, 8]', '[150, 0, 255]']],
  2: [['[255 * (1 - height), 0, 200 * height]', '[255 * height, 0, 200 * (1 - height)]']],
  3: [['time / 3', 'time / 6']],
  4: [['** 3', '** 6']],
  5: [before(END, 'glow(picture, placesOf(settings), onSurface(1 + 3.14, 14), 2, [255, 150, 30], 1);')],
  6: [
    before(
      END,
      'const second = onSurface(0.9 * (time - 1), 3 + 20 * noise(1, (time - 1) / 4));',
      'glow(picture, placesOf(settings), second, 1.6, [120, 20, 160], 1);',
    ),
  ],
  7: [
    ['size_leds: 1.6 }', 'size_leds: 1.6, tail: [120, 20, 160] }'],
    before(
      END,
      'const second = onSurface(settings.speed * (time - 1), 3 + 20 * noise(1, (time - 1) / 4));',
      'glow(picture, placesOf(settings), second, settings.size_leds, settings.tail, 1);',
    ),
  ],
  8: [['onSurface(1, 5)', 'onSurface(1, 27)']],
};
