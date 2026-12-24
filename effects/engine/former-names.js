/* What settings of our effects were called before. The names are in people's saved
 * versions, in links and in what a tree was playing, so an old one goes on
 * working for ever: whoever renames a setting adds a line here.
 *
 * One old name can stand for several new ones, in different effects: the first
 * that the effect has is meant. The ending stays (`_s`, `_leds`, `_deg`), for it says what
 * the number is; the control and its range come from it (effects/engine/catalogue/settings.js).
 */
const FORMER = {
  // One word for colours that are only counted.
  colors_1: ['colour_1'], colors_2: ['colour_2'], colors_3: ['colour_3'],
  tint_1: ['colour_1'], tint_2: ['colour_2'], tint_3: ['colour_3'], tint_4: ['colour_4'],
  one: ['colour_1'], two: ['colour_2'],
  cyan: ['colour_1'], rose: ['colour_2'],
  // What a thing is, not which colour it happens to have.
  mint: ['low'], violet: ['high', 'water_2'], ice: ['rays'],
  mint_s: ['low_s'], violet_s: ['high_s'], silk_s: ['rays_s'],
  water: ['water_1'], calm: ['water_1'], teal: ['water_2', 'arm_1'], blue: ['arm_2'], white: ['flash', 'bulb_2'], warm: ['bulb_1'],
  burgundy: ['ribbon_1'], gold: ['ribbon_2'],
  // Not like a helper: `shade` in the code of an effect is the function.
  // The order counts: the fireflies had a halo beside their glow, which is flash now.
  shade: ['dark'], glow: ['fanned', 'flash', 'halo'], glow_leds: ['halo_leds'], rise: ['rise_speed'],
  trail: ['afterglow'], trail_leds: ['afterglow_leds'],
};
export const FORMER_NAMES = Object.keys(FORMER);

/** Settings under the names they have now. What the effect does not know, and never knew, stays as it is. */
export function renamed(params, defaults) {
  const out = {};
  for (const [name, value] of Object.entries(params ?? {})) {
    const isOld = !Object.hasOwn(defaults, name) && Object.hasOwn(FORMER, name);
    const now = isOld ? FORMER[name].find(one => Object.hasOwn(defaults, one)) : undefined;
    // Who has both the old name and the new one means the new one.
    if (now === undefined) out[name] = value;
    else if (!Object.hasOwn(params, now)) out[now] = value;
  }
  return out;
}
