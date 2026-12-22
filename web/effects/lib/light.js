/* Painting with light: balls of light, mixing, sparks, and the last step that
 * brings the sum into range.
 */
import { mod, clamp, dist3, rgb, smooth } from './math.js';
import { h01 } from './random.js';
import { ZTOP, geo, bulbId, wide } from './tree.js';

/** So many LEDs in one colour, to paint on. */
export const canvas = (size, c) => Array.from({ length: size }, () => c.slice());
/** The string being drawn, in one colour. */
export const blank = (p, c) => canvas(geo(p).length, c);
export const finish = out => out.map(px => rgb(px[0], px[1], px[2]));

/** Add a soft light on the wire, its place and width in steps of wire (see
 * wire()). For patterns that go round and round it wraps from the end to the
 * start; a light with a place on the tree must not. */
export function spot(out, step, center, width, tint, power = 1, wraps = true) {
  const at = center / step, w = width / step, radius = Math.floor(3.5 * w + 1);
  const c = Math.round(at);
  for (let i = c - radius; i <= c + radius; i++) {
    const a = power * Math.exp(-0.5 * ((i - at) / w) ** 2);
    const px = out[wraps ? mod(i, out.length) : i];
    if (!px) continue;
    px[0] += tint[0] * a; px[1] += tint[1] * a; px[2] += tint[2] * a;
  }
}
export function flash(age, p) {
  if (age < 0) return 0;
  if (age < p.rise_s) return smooth(age / p.rise_s);
  age -= p.rise_s + p.hold_s;
  return age < 0 ? 1 : Math.exp(-age / p.fade_s);
}

// Taken off, so a ball of light ends at nothing instead of a step.
const EDGE = Math.exp(-0.5 * 3.2 ** 2);
/** Add a soft ball of light at a point of the room. */
export function glow(out, G, P, size, tint, power = 1) {
  if (power <= 0.002) return;
  size = wide(size);
  const reach = 3.2 * size, k = -0.5 / (size * size), reach2 = reach * reach, [x, y, z] = P;
  for (let i = 0; i < G.length; i++) {
    const L = G[i], dz = L[4] - z;
    if (dz > reach || dz < -reach) continue;
    const dx = L[2] - x, dy = L[3] - y, d2 = dx * dx + dy * dy + dz * dz;
    if (d2 > reach2) continue;
    const a = power * (Math.exp(k * d2) - EDGE) / (1 - EDGE), px = out[i];
    px[0] += tint[0] * a; px[1] += tint[1] * a; px[2] += tint[2] * a;
  }
}
/** Puts a solid light on a point of the room: it hides what was painted there
 * before, so its colour stays its own. `much` 0..1. */
export function cover(out, G, P, size, tint, much = 1) {
  if (much <= 0.002) return;
  size = wide(size);
  const reach = 2.9 * size;
  for (let i = 0; i < G.length; i++) {
    const L = G[i];
    if (Math.abs(L[4] - P[2]) > reach) continue;
    const w = 1.25 * Math.exp(-0.5 * (dist3(L, P) / size) ** 2) - 0.02;
    if (w > 0) tintTo(out[i], tint, much * Math.min(1, w));
  }
}
/** Overbright pixels are scaled whole. In dim pixels only the leading
 * colour stays: the LEDs show their lowest green and blue steps too
 * strongly, so a dim mixed colour would turn green or lilac. */
export function settle(out) {
  return out.map(px => {
    const m = Math.max(px[0], px[1], px[2]), s = Math.min(1, 255 / Math.max(m, 1)), top = m * s;
    if (top >= 65) return rgb(px[0] * s, px[1] * s, px[2] * s);
    // Blended, not a threshold: an LED wavering around one would flicker.
    const keep = smooth(clamp((top - 15) / 50, 0, 1)), most = Math.max(top, 1e-6);
    const part = v => v * s * (keep + (1 - keep) * smooth(clamp((v * s / most - 0.3) / 0.7, 0, 1)));
    return rgb(part(px[0]), part(px[1]), part(px[2]));
  });
}

export const BRIGHTS = [[255, 30, 0], [255, 140, 0], [255, 0, 120], [150, 30, 255], [0, 90, 255], [0, 220, 200], [40, 255, 60], [255, 210, 120]];
/** A quick flash: up in `rise` seconds, then dying away. */
export const blink = (age, rise, fall) => (age < 0 ? 0 : age < rise ? age / rise : Math.exp(-(age - rise) / fall));
/** Now-and-then sparkles of one bulb: about `chance` of the slots of
 * `slot` seconds hold a short glint, some of them double. */
export function glints(t, s, slot, chance, rise = 0.02, fall = 0.08) {
  const shift = h01(s + 7) * slot;
  let v = 0;
  for (let k = Math.floor((t + shift) / slot) - 1; k <= Math.floor((t + shift) / slot); k++) {
    if (h01(s * 31 + k) > chance) continue;
    const age = t + shift - (k + h01(s * 37 + k)) * slot;
    v += blink(age, rise, fall) * (0.5 + 0.5 * h01(s * 43 + k));
    if (h01(s * 41 + k) < 0.3) v += 0.7 * blink(age - 0.1, rise, fall);
  }
  return v;
}

/** Paints every LED from its height (0..1), angle, map entry and number. */
export const paintBy = (p, colour) => settle(geo(p).map((L, i) => colour(clamp(L[4] / ZTOP, 0, 1.05), L[1], L, bulbId(p, i))));
export function addTo(px, tint, w) { px[0] += tint[0] * w; px[1] += tint[1] * w; px[2] += tint[2] * w; }
/** Moves an LED's colour towards a tint, so a light passing by stays pure. */
export function tintTo(px, tint, w) { for (let c = 0; c < 3; c++) px[c] += (tint[c] - px[c]) * w; }
