/* When things happen: waves that start at irregular moments, a slow life of
 * every bulb, and a steady beat.
 */
import { TAU, clamp, smooth } from './math.js';
import { Random, h01, noise } from './random.js';
import { ZTOP, onSurface } from './tree.js';

/** Gusts and surges: now and then (sometimes twice in quick succession)
 * something starts at a point of the tree. Those that are there at t, each
 * { at, angle, point, size }: when it started, where, and 1 or a little less. */
export function happenings(t, every, seed, lasts) {
  const list = [];
  for (let k = Math.floor((t - lasts) / every) - 1; k <= Math.floor(t / every); k++) {
    const r = Random(seed * 41 + k);
    if (r.random() > 0.85) continue;
    const a = r.uniform(0, TAU), z = ZTOP * (1 - Math.sqrt(r.uniform(0.05, 0.9))), at = (k + r.uniform(0, 0.7)) * every;
    list.push({ at, angle: a, point: onSurface(a, z), size: 1 });
    if (r.random() < 0.35) {
      const a2 = a + r.uniform(-0.9, 0.9), z2 = clamp(z + r.uniform(-6, 6), 1, ZTOP - 2);
      list.push({ at: at + r.uniform(0.8, 1.5), angle: a2, point: onSurface(a2, z2), size: 0.7 });
    }
  }
  return list.filter(h => t >= h.at && t - h.at < lasts);
}
/** Each LED breathes a little at its own pace, so nothing looks painted on. */
export const alive = (t, p, id, depth = 0.5) => 1 - depth * noise(p.seed * 100 + id, t * 1.3 + 10 * h01(id));

/** 0..1 within a beat: up in a few frames, held for a moment, then falling away. */
export const hit = (x, fall = 3) => (x < 0 ? 0 : smooth(Math.min(1, x / 0.2)) * Math.exp(-fall * Math.max(0, x - 0.4)));
/** The hits of a steady beat; the last one still fading as the next comes up. */
export const pulse = (b, fall) => Math.max(hit(b - Math.floor(b), fall), hit(b - Math.floor(b) + 1, fall));
export const beatAt = (t, p) => t * p.bpm / 60;
