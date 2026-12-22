import { Random, TAU, ZTOP, addTo, alive, blank, bulbId, dist3, geo, glints, glow, h01, lerp3, onSurface, rise, settle } from 'magic-fairy-tree';

// A story in three parts: a star falls from the top, lies in the branches
// and waits, and the tree lifts it up again.
const FALL_S = 4, WAIT_S = 5, LIFT_S = 7, SHINE_S = 6, ALL_S = FALL_S + WAIT_S + LIFT_S + SHINE_S;

/** Where the star is, `age` seconds after round k has begun. */
function where(k, age, p) {
  const r = Random(p.seed + k), side = r.uniform(0, TAU), bottom = r.uniform(2, 6);
  // Down it falls faster and faster, up it goes gently and winds round the tree.
  const down = Math.min(1, age / FALL_S) ** 2, up = rise(age, FALL_S + WAIT_S, FALL_S + WAIT_S + LIFT_S);
  const z = ZTOP + (bottom - ZTOP) * (down - up);
  return onSurface(side + 1.2 * down + TAU * 1.5 * up, z, z > ZTOP - 1 ? 0 : 0.3);
}
export default {
  title: { en: 'The Lost Star', hu: 'Az elveszett csillag' },
  story: { en: 'It fell among the branches. Wait a little: the tree gives it back.', hu: 'Az ágak közé esett. Várj egy kicsit: a fa visszaadja.' },
  mood: 'calm',
  defaults: { night: [0, 3, 26], star: [255, 200, 90], halo: [30, 190, 90], seed: 5 },
  colors(t, p) {
    const G = geo(p), out = blank(p, p.night), k = Math.floor(t / ALL_S), age = t - k * ALL_S;
    G.forEach((L, i) => { const life = alive(t, p, bulbId(p, i), 0.7); out[i] = out[i].map(v => v * life); });
    const at = where(k, age, p), found = age - FALL_S - WAIT_S - LIFT_S;  // below 0: it is still on its way
    // The branches around it glow green while they carry it.
    const carried = rise(age, FALL_S + 2, FALL_S + WAIT_S) * (1 - rise(age, ALL_S - SHINE_S, ALL_S - SHINE_S + 2));
    glow(out, G, at, 4, p.halo, 0.4 * carried);
    // Its trail: dust that stays where the star has been.
    for (let n = Math.ceil((age - 2.5) / 0.08); n * 0.08 < age; n++) {
      if (n < 0) continue;
      const left = 1 - (age - n * 0.08) / 2.5;
      glow(out, G, where(k, n * 0.08, p), 0.75, lerp3(p.halo, p.star, left), 0.3 * left ** 2 * h01(97 * k + n));
    }
    // Home again, its light runs down the whole tree and sinks back.
    if (found > 0) G.forEach((L, i) => {
      const behind = 7 * found - dist3(L, [0, 0, ZTOP]);
      const light = rise(behind, 0, 4) * (1 - rise(found, 3, SHINE_S));
      addTo(out[i], p.star, light * (0.12 + glints(t, bulbId(p, i) + p.seed, 1.8, 0.5, 0.12, 0.4)));
    });
    glow(out, G, at, 1.4, p.star, 1.2 * (0.8 + 0.2 * alive(3 * t, p, k)));
    return settle(out);
  },
};
