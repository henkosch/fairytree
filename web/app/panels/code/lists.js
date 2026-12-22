/* What the effect editor offers beside the code. The words for it are in
 * locales/LANGUAGE/code.js. */

/** So many steps: effects/lessons/1.js and so on. */
export const LESSONS = 8;
/** From simple to rich; each is a file in effects/examples/. */
export const EXAMPLES = ['breathing_tree', 'climbing_ring', 'comet', 'glitter_dust', 'pebble', 'warm_breath', 'two_sparrows', 'winter_evening', 'midnight_bells', 'lost_star'];
/** The helpers a program can import, each as it is usually written. */
export const HELPERS = {
  led: ['geo(p)', 'bulbId(p, i)', 'heightOf(L)', 'ZTOP', 'REACH', 'radiusAt(z)', 'onSurface(angle, z, 0)', 'allLeds', 'strings', 'landmarks', 'dist3(L, point)', 'spiral(3)', 'wide(1)', 'wire(p)', 'repeat(p, stretch)', 'likeFirst(p)', 'onNewTree(() => { })'],
  paint: ['paintBy(p, (height, angle, L, id) => [255, 90, 8])', 'blank(p, [0, 2, 14])', 'glow(out, geo(p), point, 1.5, [255, 150, 30], 1)', 'cover(out, geo(p), point, 1, [255, 150, 30], 1)', 'spot(out, 1, 50, 4, [255, 150, 30], 1)', 'addTo(px, [255, 150, 30], 0.5)', 'tintTo(px, [255, 150, 30], 0.5)', 'settle(out)'],
  chance: ['noise(id, t / 3)', 'noise3(seed, x, y, z)', 'fbm3(seed, x, y, z)', 'h01(id)', 'Random(seed)', 'glints(t, id, 4, 0.3, 0.1, 0.3)'],
  time: ['rise(x, 0, 1)', 'soft(1.5, 5)', 'uneven(t, 1)', 'alive(t, p, id, 0.6)', 'happenings(t, 5, 1, 6)', 'blink(age, 0.1, 0.5)', 'hit(age, 2)', 'pulse(beat, 3)', 'beatAt(t, p)'],
  colour: ['lerp3(a, b, 0.5)', 'ramp([[0, [0, 0, 40]], [1, [255, 150, 30]]], x)', 'between([a, b, c], x)', 'lighter([255, 90, 8], 0.4)', 'rgb(r, g, b)'],
  night: ['byNight(p, (L, id) => [40, 10, 0])', 'dimmed(out)', 'awake(t, p, id)', 'slow(t, p, id)', 'glimmer(t, p, id)'],
  number: ['TAU', 'mod(a, n)', 'clamp(v, 0, 1)', 'smooth(u)', 'turnBy(a, b)', 'dot3(a, b)', 'tilted(0.4, 0)'],
};
export const nameOf = text => /^\w+/.exec(text)[0];
