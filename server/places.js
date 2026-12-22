/* Which points belong to which string. A layout has its strings in the order of
 * strings.json, so whoever changes that order, or takes a string away, must
 * take the points along: otherwise each string plays another one's part.
 */
import { sameId } from '../drivers/index.js';
import livingRoom from '../web/trees/living_room.js';
import { widened } from '../web/trees/look.js';
import naturalTree from '../web/trees/natural.js';

const USUAL_LEDS = 200;
export const ledsOf = config => config.leds ?? USUAL_LEDS;
/** Whether two entries mean the same lights. An id says it best: addresses change. Simulated ones have neither. */
export const sameLights = (a, b) => a.driver === b.driver && (a.id && b.id ? sameId(a.id, b.id) : a.address === b.address);

/** Where a string probably is on a tree that was measured without it: wound
 * like the others, as high and as wide as the measured points. */
function guess(leds, strings, wound) {
  const all = strings.flatMap(s => s.points), natural = naturalTree({ leds: [leds], ...wound, stacked: false }).strings[0].points;
  if (!all.length) return natural;
  const middle = c => all.reduce((sum, p) => sum + p[c], 0) / all.length, [x, y] = [middle(0), middle(1)];
  const reach = (points, x, y) => Math.max(...points.map(p => Math.hypot(p[0] - x, p[1] - y))) || 1;
  const low = Math.min(...all.map(p => p[2])), high = Math.max(...all.map(p => p[2])), top = Math.max(...natural.map(p => p[2])) || 1;
  const wide = reach(all, x, y) / reach(natural, 0, 0), up = (high - low) / top;
  return natural.map(p => [x + p[0] * wide, y + p[1] * wide, low + p[2] * up].map(v => +v.toFixed(3)));
}

/** The layout for the strings `after`, from the one that was made for `before`.
 * A string that has no points in it, or too few, gets guessed ones. With no
 * strings left it is kept as it is, and remembers in `of` whose points they are. */
export function carryOver(layout, before, after) {
  const left = layout.strings.map((string, i) => ({ config: before[i] ?? string.of ?? {}, string }));
  if (!after.length) return { ...layout, strings: left.map(({ config: { driver, id, address }, string }) => ({ ...string, of: { driver, id, address } })) };
  const kept = after.map(config => {
    const i = left.findIndex(l => l?.string && sameLights(l.config, config) && l.string.points.length >= ledsOf(config));
    if (i < 0) return null;
    const { string } = left[i];
    left[i] = null;
    return string;
  });
  return { ...layout, strings: kept.map((s, i) => s ?? { points: guess(ledsOf(after[i]), layout.strings, layout.wound), guessed: true }) };
}

/** The layout to play on: the stored one, with a place for every string. Null is
 * the ready-made tree, if its strings are as long as ours. What was not measured
 * is as wide as its owner says (web/trees/look.js). */
export function layoutFor(stored, configs, width) {
  if (stored) return widened(carryOver(stored, configs, configs), width);
  const fits = configs.length <= livingRoom.strings.length && configs.every((c, i) => ledsOf(c) === livingRoom.strings[i].points.length);
  return fits ? null : widened({ ...naturalTree({ leds: configs.map(ledsOf) }), guessed: true }, width);
}
