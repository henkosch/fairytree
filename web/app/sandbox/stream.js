/* What view3d.js plays while code runs in a box: an effect whose pictures come
 * from there, asked for a little ahead. When they are late, the last one stays.
 */
import { FPS } from './box.js';

const AHEAD = 8, BATCH = 4, AGAIN_MS = 1000;

/** An effect for view.play(). `tell(problem, over)` hears of mistakes while it
 * plays; `over` if the box is gone, otherwise it is tried again. */
export function streamOf(box, params, tell) {
  const size = 3 * box.leds.reduce((a, n) => a + n, 0), starts = box.leds.map((_, k) => 3 * box.leds.slice(0, k).reduce((a, n) => a + n, 0));
  const pictures = new Map();            // picture number -> its colours
  let wanted = 0, last = null, busy = false, resting = false, took = 0, change = 0;

  async function fill() {
    if (busy || resting || box.closed) return;
    // One that cannot keep up is asked for what will be needed when the answer comes.
    let from = pictures.has(wanted) ? wanted : wanted + Math.min(FPS, Math.round(took * FPS));
    while (pictures.has(from)) from++;
    if (from >= wanted + AHEAD + took * FPS) return;
    busy = true;
    const mine = change, began = performance.now();
    try {
      const { frames } = await box.frames(from, BATCH, params);
      took = (performance.now() - began) / 1000;
      if (mine === change) for (let k = 0; k < BATCH; k++) pictures.set(from + k, frames.subarray(k * size, (k + 1) * size));
    } catch (e) {
      if (e.problem?.reason !== 'closed') tell(e.problem ?? { message: e.message }, box.closed);
      resting = true; setTimeout(() => { resting = false; fill(); }, AGAIN_MS);
    }
    busy = false;
    fill();
  }
  /** The newest picture that is not from the future. */
  function pictureAt(frame) {
    let best = -1;
    for (const f of pictures.keys()) if (f <= frame && f > best) best = f;
    if (best >= 0) { last = pictures.get(best); for (const f of pictures.keys()) if (f < best || f > frame + 5 * FPS) pictures.delete(f); }
    return last;
  }
  return {
    /** The settings, from now on. */
    tune(next) { params = next; pictures.clear(); change++; fill(); },
    effect: {
      id: 'code', defaults: {}, leds: box.leds,
      /** null as long as no picture has come at all. */
      colors(t, { string }) {
        const frame = Math.round(t * FPS);
        if (frame !== wanted) { if (frame < wanted) pictures.clear(); wanted = frame; }
        fill();
        const now = pictureAt(frame), from = starts[string - 1];
        return now && Array.from({ length: box.leds[string - 1] ?? 0 }, (_, i) => [now[from + 3 * i], now[from + 3 * i + 1], now[from + 3 * i + 2]]);
      },
    },
  };
}
