/* A card's picture as long as it has no video: the effect itself, drawn as
 * dots on a sketch of the tree. However many cards there are, only one is
 * drawn at a time, and only those on the screen, so the page stays light.
 */
import { drawer, strings } from '../effects/draw.js';

const W = 180, H = 240, FOOT = 206, HIGH = 158;      // the tree's place in the picture
const PAUSE_MS = 90;
const LOOKS = [0.676, -0.737];                       // from the same side as the videos
const calm = matchMedia('(prefers-reduced-motion: reduce)');

let sketch = null;
/** The bare fir, the same behind every effect. */
function fir() {
  if (sketch) return sketch;
  sketch = document.createElement('canvas'); sketch.width = W; sketch.height = H;
  const g = sketch.getContext('2d');
  g.fillStyle = '#0b0907'; g.fillRect(W / 2 - 13, FOOT + 6, 26, 16); g.fillRect(W / 2 - 1.5, 30, 3, FOOT - 24);
  // Tiers of branches, each with a ragged hem, the lower ones behind.
  for (let tier = 10; tier >= 0; tier--) {
    const y = 34 + tier * 15.5, reach = 8 + tier * 5.6, teeth = 5 + tier;
    g.fillStyle = tier % 2 ? '#0c1b12' : '#0f2217';
    g.beginPath(); g.moveTo(W / 2, y - 8);
    for (let k = 0; k <= 2 * teeth; k++) {
      const u = k / teeth - 1;
      g.lineTo(W / 2 + reach * u, y + 21 - 6 * Math.abs(u) + (k % 2 ? -5 : 1.5));
    }
    g.fill();
  }
  g.fillStyle = '#5c1418'; g.beginPath(); g.moveTo(W / 2 - 3, 40); g.lineTo(W / 2, 16); g.lineTo(W / 2 + 3, 40); g.fill();
  return sketch;
}

function draw(canvas, draws, t) {
  const g = canvas.getContext('2d'), tree = strings(), all = tree.flat();
  const top = Math.max(1e-6, ...all.map(L => L[4])), wide = Math.max(1e-6, ...all.map(L => Math.hypot(L[2], L[3])));
  const k = Math.min(HIGH / top, 78 / wide), pictures = draws.map(one => one(t));
  // The wall behind catches the light of all of them.
  const sum = [0, 0, 0]; let n = 0;
  for (const leds of pictures) for (const px of leds) { n++; for (let c = 0; c < 3; c++) sum[c] += px[c]; }
  const wall = (by, floor) => `rgb(${sum.map(v => Math.round(Math.min(150, 255 * (by * v / Math.max(1, n) / 255) ** 0.7) + floor)).join()})`;
  const light = g.createRadialGradient(W / 2, 130, 10, W / 2, 130, 170);
  light.addColorStop(0, wall(0.7, 8)); light.addColorStop(1, wall(0.16, 4));
  g.globalCompositeOperation = 'source-over'; g.fillStyle = light; g.fillRect(0, 0, W, H);
  g.drawImage(fir(), 0, 0);
  g.globalCompositeOperation = 'lighter';
  pictures.forEach((leds, s) => leds.forEach((px, i) => {
    const m = Math.max(...px); if (m < 4) return;
    const [, , x, y, z] = tree[s][i], behind = -LOOKS[1] * y + LOOKS[0] * x < -2;
    const seen = (m / 255) ** 0.45 * (behind ? 0.5 : 1), at = [W / 2 + k * (LOOKS[0] * y + LOOKS[1] * x), FOOT - k * z];
    for (const [size, by] of [[4.2 * seen, 0.3], [1.5, 0.9]]) {
      g.fillStyle = `rgba(${px.map(v => Math.round(v / m * 255)).join()},${(by * seen).toFixed(2)})`;
      g.beginPath(); g.arc(...at, size, 0, 7); g.fill();
    }
  }));
}

/** A small picture of a show that does not move, for lists: the still of its video, or drawn. */
export function thumb({ id, effect, params, name }) {
  if (!name) return Object.assign(document.createElement('img'), { src: `clips/${id}.jpg`, alt: '', loading: 'lazy', className: 'thumb', onerror() { this.style.visibility = 'hidden'; } });
  const canvas = Object.assign(document.createElement('canvas'), { width: W, height: H, className: 'thumb' });
  draw(canvas, strings().map((_, s) => drawer(effect, params, s + 1)), 5);
  return canvas;
}

const waiting = [];             // the canvases on the screen, the next one first
let timer = 0;
function next() {
  timer = 0;
  const one = waiting.shift();
  if (!one) return;
  const from = performance.now();
  // Another tree may have more strings.
  if (one.draws.length !== strings().length) one.begin();
  if (!document.hidden) draw(one.canvas, one.draws, calm.matches ? 5 : 5 + from / 1000);
  if (!calm.matches) waiting.push(one);
  // Never more than a tenth of the time, on a slow phone either.
  if (waiting.length) timer = setTimeout(next, Math.max(PAUSE_MS, 10 * (performance.now() - from)));
}

/** A picture of a show. It moves slowly while `seen(true)` says that it is on the screen. */
export function drawing({ effect, params }) {
  const canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  const one = { canvas, draws: null, begin() { one.draws = strings().map((_, s) => drawer(effect, params, s + 1)); } };
  return {
    canvas,
    seen(on) {
      const at = waiting.indexOf(one);
      if (!on) { if (at >= 0) waiting.splice(at, 1); return; }
      one.begin();
      if (at < 0) waiting.unshift(one);
      timer ||= setTimeout(next, 0);
    },
  };
}
