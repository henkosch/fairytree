import { TAU, mod, clamp, rgb, smooth, dist2, dist3 } from '../lib/math.js';
import { Random, h01, noise } from '../lib/random.js';
import { allLeds, geo, likeFirst, wire, onNewTree } from '../lib/tree.js';
import { spot } from '../lib/light.js';
import { happenings } from '../lib/time.js';

// Candles on an old-fashioned tree: lit one by one from the bottom up,
// flickering, swaying, now and then a draft; they burn down and a new one
// is lit elsewhere in the same part of the tree. `count` is for a string that
// holds half of the tree's LEDs; others get their share.
const CANDLES = {
  count: 14, seed: 1903, bright: [255, 100, 18], deep: [255, 48, 0], glow: [38, 9, 0], night: [0, 0, 0],
  glow_leds: 2.3, light_every_s: 0.7, flicker: 1.3, lean_leds: 0.8,
  burn_min_s: 35, burn_max_s: 120, out_s: 6, gap_min_s: 2, gap_max_s: 9,
  draft_min_s: 7, draft_max_s: 16, draft_s: 2.2, draft_speed: 2.6,
};
const candleCache = new Map();
onNewTree(() => candleCache.clear());
function candleState(p) {
  const key = JSON.stringify(p);
  let st = candleCache.get(key);
  if (st) return st;
  const r = Random(p.seed), T = likeFirst(p), n = T.length;
  // Each needs a few LEDs around it, or the string would be all flames.
  const count = clamp(Math.round(2 * p.count * n / allLeds.length), 1, Math.ceil(n / 8));
  const chosen = [r.randrange(Math.floor(n / 6))], away = new Array(n).fill(Infinity);
  while (chosen.length < count) {
    const last = T[chosen[chosen.length - 1]];
    let best = 0, bestV = -1;
    for (let i = 0; i < n; i++) {
      away[i] = Math.min(away[i], dist2(T[i], last));
      const v = away[i] + r.random() * 2;
      if (v > bestV) { bestV = v; best = i; }
    }
    chosen.push(best);
  }
  chosen.sort((a, b) => T[a].z - T[b].z);                // lit from the bottom up
  const areas = chosen.map(() => []);
  for (let i = 0; i < n; i++) {
    let k = 0;
    chosen.forEach((c, j) => { if (dist2(T[i], T[c]) < dist2(T[i], T[chosen[k]])) k = j; });
    areas[k].push(i);
  }
  st = { chosen, areas, lives: new Map(), cursor: new Array(count).fill(0), drafts: new Map(), light: new Map() };
  if (candleCache.size > 100) candleCache.clear();
  candleCache.set(key, st);
  return st;
}
function life(st, p, k, g) {
  const key = k * 100000 + g;
  let v = st.lives.get(key);
  if (v) return v;
  const r = Random(p.seed * 1000 + k * 97 + g);
  let led, lit, burn;
  if (g === 0) {
    led = st.chosen[k]; lit = k * p.light_every_s + 0.4;
    burn = r.uniform(p.burn_min_s * 0.4, p.burn_max_s);   // the first ones go at scattered times
  } else {
    led = r.choice(st.areas[k]); lit = life(st, p, k, g - 1)[3];
    burn = r.uniform(p.burn_min_s, p.burn_max_s);
  }
  const end = lit + burn;
  v = [led, lit, end, end + p.out_s + r.uniform(p.gap_min_s, p.gap_max_s)];
  st.lives.set(key, v);
  return v;
}
function currentLife(st, p, k, t) {
  let g = st.cursor[k];
  if (t < life(st, p, k, g)[1]) g = 0;
  while (t >= life(st, p, k, g)[3]) g++;
  st.cursor[k] = g;
  return [g, life(st, p, k, g)];
}
function draftStrength(st, p, t, angle) {
  const longest = p.draft_max_s;
  let strength = 0;
  for (const slot of [Math.floor(t / longest) - 1, Math.floor(t / longest)]) {
    let d = st.drafts.get(slot);
    if (!d) {
      const r = Random(p.seed * 131 + slot);
      d = [slot * longest + r.uniform(0, longest - p.draft_min_s), r.uniform(0, TAU)];
      st.drafts.set(slot, d);
    }
    // The draft travels around the tree from its origin, both ways.
    const away = Math.abs(mod(angle - d[1] + TAU / 2, TAU) - TAU / 2);
    const age = t - d[0] - away / p.draft_speed;
    if (age > 0 && age < p.draft_s)
      strength = Math.max(strength, (age < 0.3 ? age / 0.3 : 1) * (1 - age / p.draft_s) ** 1.5);
  }
  return strength;
}
function flame(st, p, t, seed, lit, end, angle) {
  const age = t - lit, out = (t - end) / p.out_s;
  if (age < 0 || out >= 1) return 0;
  // Match flare, then the wick takes a moment to draw up.
  const start = Math.min(1, age / 1.2) * 0.9 + 0.5 * Math.exp(-age / 0.12);
  // Breathing, wavering and a fast restless shiver, never quite still.
  let wave = 0.20 * noise(seed, t * 0.8) + 0.17 * noise(seed + 50, t * 3.1) + 0.13 * noise(seed + 90, t * 7.7) - 0.25;
  // Now and then the flame sputters, and it sputters hard as it goes out.
  let sputter = Math.max(0, noise(seed + 210, t * 0.45) - 0.78) / 0.22;
  if (out > 0) sputter = Math.max(sputter, out);
  if (sputter) wave -= sputter * 0.45 * noise(seed + 250, t * 11);
  const gust = draftStrength(st, p, t, angle);
  if (gust) wave -= gust * (0.15 + 0.45 * noise(seed + 130, t * 13));
  const fading = out > 0 ? (1 - out) ** 1.6 : 1;
  return Math.max(0.05, start * (0.86 + p.flicker * wave)) * fading;
}
/** G: where the LEDs are that catch the light. */
function candles(t, p, G) {
  const st = candleState(p), flames = [], { step } = wire(p);
  for (let k = 0; k < st.chosen.length; k++) {
    const [g, [led, lit, end]] = currentLife(st, p, k, t);
    const seed = p.seed * 100 + k * 31 + g;
    const f = flame(st, p, t, seed, lit, end, G[led].angle);
    if (f > 0) flames.push([led, f, seed]);
  }
  // The branches catch the light, so they flicker and darken with the flame.
  const warm = new Float64Array(G.length);
  for (const [led, f] of flames) {
    const key = (G === geo(p) ? 'a' : 'b') + led;
    let w = st.light.get(key);
    if (!w) {
      w = G.map(L => Math.exp(-Math.sqrt(dist2(L, G[led])) / p.glow_leds));
      st.light.set(key, w);
    }
    for (let i = 0; i < G.length; i++) warm[i] += w[i] * f * f;
  }
  const out = Array.from(warm, w => [0, 1, 2].map(k => p.night[k] + p.glow[k] * w));
  for (const [led, f, seed] of flames) {
    // Pale gold when it burns tall, deep orange-red when it dips;
    // every candle is a slightly different wax.
    let heat = clamp((f - 0.45) / 0.55, 0, 1);
    heat = clamp(heat + 0.35 * (h01(seed) - 0.5), 0, 1);
    const core = [0, 1, 2].map(k => p.deep[k] + (p.bright[k] - p.deep[k]) * heat);
    // The flame sways, so the light slides between neighbouring LEDs.
    const lean = p.lean_leds * (noise(seed + 300, t * 1.7) - 0.5) * 2;
    spot(out, step, led * step + lean, 0.6, core.map(c => c * Math.min(1.1, f)), 1, false);
    spot(out, step, led * step + lean, 1.6, core.map(c => c * 0.07 * f), 1, false);
  }
  // Scale an overbright pixel as a whole, so the flame keeps its hue.
  // Dim light holds no green or blue: the LEDs show their lowest green
  // and blue steps as bright as a much stronger red, so a dim glow turned
  // green or lilac, flipping as those steps came and went.
  return out.map(px => {
    const s = Math.min(1, 255 / Math.max(px[0], px[1], px[2], 1)), r = px[0] * s;
    return rgb(r, px[1] * s * smooth(clamp((r - 20) / 60, 0, 1)), px[2] * s * smooth(clamp((r - 80) / 100, 0, 1)));
  });
}

// Candles in a draughty room: now and then a gust comes in somewhere and
// passes through the tree; the flames flare as it arrives, bow and gutter
// as it goes by, then slowly stand up again.
const DRAFTY = { ...CANDLES, draft_s: 9, speed_leds: 5, gust_seed: 151 };
function drafty(t, p) {
  const G = geo(p), out = candles(t, p, G), gusts = happenings(t, p.draft_s, p.gust_seed, 9);
  return out.map((px, i) => {
    let f = 1;
    for (const g of gusts) {
      const dist = dist3(G[i], g.point), strength = g.size * Math.exp(-dist / 22);
      const e = dist - p.speed_leds * (t - g.at);   // > 0: not reached yet
      if (e > 0) f *= 1 + 0.3 * strength * Math.exp(-0.5 * ((e - 1) / 0.8) ** 2);
      else {
        const since = -e / p.speed_leds;
        f *= 1 - strength * Math.exp(-since / 0.7) * (0.6 + 0.5 * (noise(g.at * 100 + i, 14 * t) - 0.5));
      }
    }
    const s = Math.min(Math.max(f, 0.05), 255 / Math.max(px[0], 1)), r = px[0] * s;
    return rgb(r, px[1] * s * smooth(clamp((r - 20) / 60, 0, 1)), px[2] * s * smooth(clamp((r - 80) / 100, 0, 1)));
  });
}

/** Every string has candles of its own. */
const forString = (p, n) => ({ ...p, seed: p.seed + 508 * (n - 1) });

export default [{
  id: 'candles',
  mood: 'calm',
  defaults: CANDLES,
  colors: (t, p) => candles(t, p, likeFirst(p)),
  forString,
}, {
  id: 'candles_3d',
  mood: 'calm',
  defaults: CANDLES,
  colors: (t, p) => candles(t, p, geo(p)),
  forString,
}, {
  id: 'candles_drafty',
  mood: 'calm',
  defaults: DRAFTY,
  colors: drafty,
  forString,
}];
