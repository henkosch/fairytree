import { Random, ZTOP, addTo, alive, bulbId, dist3, geo, glints, h01, noise, rise, settle, soft, tintTo } from 'magic-fairy-tree';

// A bell rings in the treetop, at moments nobody can foretell. Each stroke is
// a ring of gold that runs down the tree; the windows it passes light up, glow
// for a while and go dark again. Between the strokes the snow glimmers blue.
const PACE = 9;                                                                // LED spacings a second
const LASTS_S = 11;                                                            // a stroke is forgotten after that

/** The strokes that can still be seen at time t. Chance decides, but from the
 * stroke's number: every string and every browser gets the same. */
function strokes(t, p) {
  const list = [];
  for (let k = Math.floor((t - LASTS_S) / p.every_s) - 1; k <= Math.floor(t / p.every_s); k++) {
    const r = Random(p.seed * 131 + k), at = (k + r.uniform(0, 0.8)) * p.every_s;
    if (t >= at && t - at < LASTS_S) list.push({ at, loud: r.uniform(0.6, 1) });
  }
  return list;
}
export default {
  title: { en: 'Midnight Bells', hu: 'Éjféli harang' },
  story: { en: 'The first stroke wakes the highest window, and then, one after the other, the whole village.', hu: 'Az első kondulás a legfelső ablakot ébreszti fel, aztán sorra az egész falut.' },
  mood: 'calm',
  defaults: { snow: [10, 30, 90], gold: [255, 150, 30], window: [255, 80, 8], every_s: 6, seed: 12 },
  colors(t, p) {
    const now = strokes(t, p), top = [0, 0, ZTOP], width = soft(1.2, PACE);    // the faster, the softer: then nothing flickers
    return settle(geo(p).map((L, i) => {
      const id = bulbId(p, i), away = dist3(L, top);
      // Below everything: snow that drifts between dark and dim, no two bulbs alike.
      const drift = rise(noise(p.seed, 0.12 * L[4] + L[1] + 0.35 * t), 0.35, 0.9);
      const px = p.snow.map(v => v * (0.15 + 0.85 * drift) * alive(t, p, id, 0.6));
      const isWindow = h01(id * 13 + p.seed) < 0.4;
      for (const s of now) {
        const age = t - s.at, ahead = away - PACE * age;                       // > 0: the ring is not here yet
        const fade = s.loud * (1 - rise(age, LASTS_S - 3, LASTS_S));           // gone before it is forgotten
        addTo(px, p.gold, fade * Math.exp(-0.5 * (ahead / width) ** 2) * Math.exp(-age / 3));
        if (isWindow && ahead < 0) {
          const since = -ahead / PACE, stays = 2 + 5 * h01(id * 7 + s.at);     // each window goes dark in its own time
          tintTo(px, p.window, fade * rise(since, 0, 0.5) * (1 - rise(since, stays, stays + 1.5)) * (0.6 + 0.4 * noise(id, 2 * t)));
        }
      }
      addTo(px, [255, 225, 190], 0.6 * glints(t, id * 5 + p.seed, 4, 0.25, 0.1, 0.3));   // here and there a snowflake catches the light
      return px;
    }));
  },
};
