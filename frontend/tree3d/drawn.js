/* A card's picture as long as it has no video: a still of the effect itself,
 * drawn as dots on a sketch of the tree. Only what is on the screen is drawn,
 * one after the other, so the page stays light.
 */
import { drawer, strings } from '../../effects/engine/draw.js';
import { onNewTree } from '../../effects/engine/lib/tree.js';
import { pictureOf } from '../../effects/engine/flashing.js';

const W = 180;
const H = 240;
/** The tree's place in the picture: where it stands, and how high it is. */
const FOOT = 206;
const HIGH = 158;
const LOOKS = [0.676, -0.737]; // from the same side as the videos

/** The moment on the picture of an effect somebody wrote: looking for the best one would take too long. */
const STILL_S = 5;

let sketch = null;
/** The bare fir, the same behind every effect. */
function fir() {
  if (sketch) return sketch;
  sketch = document.createElement('canvas');
  sketch.width = W;
  sketch.height = H;
  const g = sketch.getContext('2d');
  g.fillStyle = '#0b0907';
  g.fillRect(W / 2 - 13, FOOT + 6, 26, 16);
  g.fillRect(W / 2 - 1.5, 30, 3, FOOT - 24);
  // Tiers of branches, each with a ragged hem, the lower ones behind.
  for (let tier = 10; tier >= 0; tier--) {
    const y = 34 + tier * 15.5;
    const reach = 8 + tier * 5.6;
    const teeth = 5 + tier;
    g.fillStyle = tier % 2 ? '#0c1b12' : '#0f2217';
    g.beginPath();
    g.moveTo(W / 2, y - 8);
    for (let k = 0; k <= 2 * teeth; k++) {
      const u = k / teeth - 1;
      g.lineTo(W / 2 + reach * u, y + 21 - 6 * Math.abs(u) + (k % 2 ? -5 : 1.5));
    }
    g.fill();
  }
  g.fillStyle = '#5c1418';
  g.beginPath();
  g.moveTo(W / 2 - 3, 40);
  g.lineTo(W / 2, 16);
  g.lineTo(W / 2 + 3, 40);
  g.fill();
  return sketch;
}

function draw(canvas, draws, t) {
  const g = canvas.getContext('2d');
  const tree = strings();
  const all = tree.flat();
  const top = Math.max(1e-6, ...all.map(L => L.z));
  const wide = Math.max(1e-6, ...all.map(L => Math.hypot(L.x, L.y)));
  const k = Math.min(HIGH / top, 78 / wide);
  const pictures = draws.map(one => one(t));
  // The wall behind catches the light of all of them.
  const sum = [0, 0, 0];
  let n = 0;
  for (const leds of pictures)
    for (const px of leds) {
      n++;
      for (let c = 0; c < 3; c++) sum[c] += px[c];
    }
  const wall = (by, floor) =>
    `rgb(${sum.map(v => Math.round(Math.min(150, 255 * ((by * v) / Math.max(1, n) / 255) ** 0.7) + floor)).join()})`;
  const light = g.createRadialGradient(W / 2, 130, 10, W / 2, 130, 170);
  light.addColorStop(0, wall(0.7, 8));
  light.addColorStop(1, wall(0.16, 4));
  g.globalCompositeOperation = 'source-over';
  g.fillStyle = light;
  g.fillRect(0, 0, W, H);
  g.drawImage(fir(), 0, 0);
  g.globalCompositeOperation = 'lighter';
  pictures.forEach((leds, s) =>
    leds.forEach((px, i) => {
      const m = Math.max(...px);
      if (m < 4) return;
      const { x, y, z } = tree[s][i];
      const behind = -LOOKS[1] * y + LOOKS[0] * x < -2;
      const seen = (m / 255) ** 0.45 * (behind ? 0.5 : 1);
      const at = [W / 2 + k * (LOOKS[0] * y + LOOKS[1] * x), FOOT - k * z];
      for (const [size, by] of [
        [4.2 * seen, 0.3],
        [1.5, 0.9],
      ]) {
        g.fillStyle = `rgba(${px.map(v => Math.round((v / m) * 255)).join()},${(by * seen).toFixed(2)})`;
        g.beginPath();
        g.arc(...at, size, 0, 7);
        g.fill();
      }
    }),
  );
}

/** A small picture of a show that does not move, for lists: the still of its video, or drawn. */
export function thumb({ id, effect, params, name }) {
  if (!name)
    return Object.assign(document.createElement('img'), {
      src: `frontend/clips/${id}.jpg`,
      alt: '',
      loading: 'lazy',
      className: 'thumb',
      onerror() {
        this.style.visibility = 'hidden';
      },
    });
  const canvas = Object.assign(document.createElement('canvas'), { width: W, height: H, className: 'thumb' });
  if (effect.still) drawStill(canvas, effect, params);
  else {
    const draws = strings().map((_, s) => drawer(effect, params, s + 1));
    draw(canvas, draws, bestMoment(draws));
  }
  return canvas;
}
/** One that somebody wrote draws somewhere else (sandbox/sandboxed-effect.js), and its picture comes later. */
function drawStill(canvas, effect, params) {
  const leds = strings().map(string => string.length);
  effect.still(STILL_S, params).then(
    bytes => draw(canvas, drawsOf(bytes, leds), 0),
    () => {},
  );
}

/** A moment with much to see: the brightest of a few. */
function bestMoment(draws) {
  let best = 5;
  let most = -1;
  for (let t = 3; t < 24; t += 1.75) {
    let sum = 0;
    for (const one of draws) for (const px of one(t)) sum += px[0] + px[1] + px[2];
    if (sum > most) {
      most = sum;
      best = t;
    }
  }
  return best;
}

/** What draws the strings of one picture that was worked out elsewhere: the bytes of all LEDs, string after string. */
const drawsOf = (bytes, leds) => pictureOf(bytes, leds).map(string => () => string);
/** A picture of such a one. */
export function drawFrame(bytes, leds) {
  const canvas = Object.assign(document.createElement('canvas'), { width: W, height: H, className: 'thumb' });
  draw(canvas, drawsOf(bytes, leds), 0);
  return canvas;
}

const waiting = []; // the pictures still to be drawn, one after the other
const shown = new Set(); // those on the screen: another tree draws them again
let timer = 0;
const soon = one => {
  waiting.push(one);
  timer ||= setTimeout(next, 0);
};
onNewTree(() => shown.forEach(soon));
function next() {
  timer = 0;
  waiting.shift()?.();
  if (waiting.length) timer = setTimeout(next, 30);
}

/** A picture of a show, a still: many small moving ones made the page stutter.
 * It is drawn the first time that `seen(true)` says it is on the screen, and
 * again only when another tree has come. */
export function drawing({ effect, params }) {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  let tree = null;
  const now = () => {
    if (!shown.has(now) || tree === strings()) return;
    tree = strings();
    if (effect.still) {
      drawStill(canvas, effect, params);
      return;
    }
    const draws = tree.map((_, s) => drawer(effect, params, s + 1));
    draw(canvas, draws, bestMoment(draws));
  };
  return {
    canvas,
    seen(yes) {
      if (yes) {
        shown.add(now);
        soon(now);
      } else shown.delete(now);
    },
  };
}
