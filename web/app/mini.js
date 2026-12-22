/* A small flat picture of the tree with a show on it, for what has no video of
 * its own: profiles, for example. It draws the real thing, so its colours are
 * always right.
 */
import { drawer, strings } from '../effects/draw.js';
import { ZTOP } from '../effects/lib/tree.js';

const W = 180, H = 240, TOP = 26, FOOT = 214, FPS = 12;

let placed = null, of = null;          // where the lights are in the picture, for the tree in use
function places() {
  if (of === strings()) return placed;
  of = strings();
  const reach = Math.max(...of.flat().map(([, , x, y]) => Math.hypot(x, y))) || 1, scale = Math.min((FOOT - TOP) / ZTOP, 76 / reach);
  // Those at the back only shimmer through.
  placed = of.map(s => s.map(([, , x, y, z]) => ({ x: W / 2 + scale * (0.8 * x - 0.6 * y), y: FOOT - z * (FOOT - TOP) / ZTOP, light: 0.6 * x + 0.8 * y > -0.15 * reach ? 1 : 0.35 })));
  return placed;
}

/** `canvas` shows the effect: run(true) lets it move, run(false) stops it. */
export function createMini(canvas, { effect, params }) {
  canvas.width = 2 * W; canvas.height = 2 * H;
  const c = canvas.getContext('2d'), began = performance.now();
  let timer = 0;
  function draw(t) {
    const where = places();
    c.setTransform(2, 0, 0, 2, 0, 0);
    c.globalCompositeOperation = 'source-over';
    c.fillStyle = '#070b09'; c.fillRect(0, 0, W, H);
    const fir = c.createLinearGradient(0, TOP, 0, FOOT);
    fir.addColorStop(0, '#122019'); fir.addColorStop(1, '#0b1510');
    c.fillStyle = fir;
    c.beginPath(); c.moveTo(W / 2, TOP - 12); c.lineTo(W / 2 + 82, FOOT + 6); c.quadraticCurveTo(W / 2, FOOT + 20, W / 2 - 82, FOOT + 6); c.fill();
    c.globalCompositeOperation = 'lighter';
    where.forEach((string, k) => {
      const px = drawer(effect, params, k + 1)(t);
      string.forEach(({ x, y, light }, i) => {
        const top = Math.max(...px[i]);
        if (top < 2) return;
        // A screen shows dim colours much darker than an LED does.
        const by = light * (top / 255) ** -0.45, tint = px[i].map(v => Math.min(255, Math.round(v * by))).join();
        for (const [size, much] of [[11, 0.05], [6, 0.1], [3.2, 0.3], [1.6, 1]]) { c.fillStyle = `rgba(${tint},${much})`; c.beginPath(); c.arc(x, y, size, 0, 7); c.fill(); }
      });
    });
  }
  const now = () => 4 + (performance.now() - began) / 1000;
  return {
    still: () => draw(4),
    run(on) { clearInterval(timer); if (on) { draw(now()); timer = setInterval(() => draw(now()), 1000 / FPS); } },
  };
}

/** A small still picture of a show, for lists. */
export function thumb(show) {
  if (!show.name) return Object.assign(document.createElement('img'), { src: `clips/${show.id}.jpg`, alt: '', loading: 'lazy', className: 'thumb', onerror() { this.style.visibility = 'hidden'; } });
  const canvas = Object.assign(document.createElement('canvas'), { className: 'thumb' });
  createMini(canvas, show).still();
  return canvas;
}
