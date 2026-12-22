/* Painting with light: balls of light, mixing, sparks, and the last step that
 * brings the sum into range.
 */
import { N, mod, clamp, rgb, smooth } from './math.js';
import { h01 } from './random.js';
import { ZTOP, geo, bulbId } from './tree.js';

/** Add a soft light, wrapping from the end of the string to the start. */
export function spot(canvas, center, width, tint, power = 1) {
  const radius = Math.floor(3.5 * width + 1);
  const c = Math.round(center);
  for (let i = c - radius; i <= c + radius; i++) {
    const a = power * Math.exp(-0.5 * ((i - center) / width) ** 2);
    const px = canvas[mod(i, N)];
    px[0] += tint[0] * a; px[1] += tint[1] * a; px[2] += tint[2] * a;
  }
}
export const blank = c => Array.from({ length: N }, () => c.slice());
export const finish = out => out.map(px => rgb(px[0], px[1], px[2]));
export function flash(age, p) {
  if (age < 0) return 0;
  if (age < p.rise_s) return smooth(age / p.rise_s);
  age -= p.rise_s + p.hold_s;
  return age < 0 ? 1 : Math.exp(-age / p.fade_s);
}

/** Add a soft ball of light at a point of the room. */
const EDGE = Math.exp(-0.5 * 3.2 ** 2);
 // taken off, so a ball of light ends at nothing instead of a step
export function glow(out, G, P, size, tint, power = 1) {
  if (power <= 0.002) return;
  const reach = 3.2 * size, k = -0.5 / (size * size);
  for (let i = 0; i < N; i++) {
    const L = G[i];
    const dz = L[4] - P[2];
    if (dz > reach || dz < -reach) continue;
    const d2 = (L[2] - P[0]) ** 2 + (L[3] - P[1]) ** 2 + dz * dz;
    if (d2 > reach * reach) continue;
    const a = power * (Math.exp(k * d2) - EDGE) / (1 - EDGE), px = out[i];
    px[0] += tint[0] * a; px[1] += tint[1] * a; px[2] += tint[2] * a;
  }
}
/** Overbright pixels are scaled whole. In dim pixels only the leading
 * colour stays: the LEDs show their lowest green and blue steps too
 * strongly, so a dim mixed colour would turn green or lilac. */
export function settle(out) {
  return out.map(px => {
    const m = Math.max(px[0], px[1], px[2]), s = Math.min(1, 255 / Math.max(m, 1)), top = m * s;
    const keep = smooth(clamp((top - 15) / 50, 0, 1));
    // Blended, not a threshold: an LED wavering around one would flicker.
    return rgb(...px.map(v => v * s * (keep + (1 - keep) * smooth(clamp((v * s / Math.max(top, 1e-6) - 0.3) / 0.7, 0, 1)))));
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
export const addTo = (px, tint, w) => { for (let c = 0; c < 3; c++) px[c] += tint[c] * w; };
/** Moves an LED's colour towards a tint, so a light passing by stays pure. */
export const tintTo = (px, tint, w) => { for (let c = 0; c < 3; c++) px[c] += (tint[c] - px[c]) * w; };
