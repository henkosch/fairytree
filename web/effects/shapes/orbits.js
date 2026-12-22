import { TAU, tilted } from '../lib/math.js';
import { noise } from '../lib/random.js';
import { ZTOP, geo, REACH, onTrunk } from '../lib/tree.js';
import { blank, glow, settle } from '../lib/light.js';

// A small solar system: a pulsing sun in the middle of the tree, planets on
// tilted orbits through it with fading trails, one with a moon.
const ORBITS = { year_s: 9, sun: [255, 150, 20], size_leds: 1.3, trail: 0.55, seed: 3 };
const PLANETS = [
  // reach (1 = the whole tree), tilt (deg), lean (rad), colour, speed
  { reach: 0.35, tilt: 20, lean: 0, tint: [255, 40, 0], speed: 1.6 },
  { reach: 0.6, tilt: 55, lean: 1.3, tint: [0, 120, 255], speed: 1, moon: true },
  { reach: 0.85, tilt: 75, lean: 2.6, tint: [255, 170, 20], speed: 0.7 },
  { reach: 1.0, tilt: 35, lean: 4.4, tint: [170, 40, 255], speed: 0.5 },
  { reach: 0.75, tilt: 85, lean: 5.5, tint: [20, 255, 120], speed: -0.8 },
];
function orbits(t, p) {
  const G = geo(p), out = blank(p, [0, 0, 0]), C = onTrunk(ZTOP * 0.47), R = ZTOP * 0.47;
  const squeeze = 0.85 * REACH / R;   // the tree is tall and narrow: so are the orbits
  const at = (P, phi) => {
    const q = axis => R * P.reach * (Math.cos(phi) * P.orbit.e1[axis] + Math.sin(phi) * P.orbit.e2[axis]);
    return { x: squeeze * q('x'), y: squeeze * q('y'), z: C.z + q('z') };
  };
  glow(out, G, C, 2.2 * (1 + 0.08 * Math.sin(3 * t)), p.sun, 1.1 + 0.4 * noise(p.seed, 4 * t));
  PLANETS.forEach((P, k) => {
    P.orbit = P.orbit || tilted(P.tilt * Math.PI / 180, P.lean);
    const phi = TAU * P.speed * t / p.year_s + P.lean, back = Math.sign(P.speed) * 0.11;
    for (let j = 6; j >= 1; j--) glow(out, G, at(P, phi - j * back), 0.8 * p.size_leds, P.tint, p.trail * (1 - j / 7) ** 1.5);
    const here = at(P, phi);
    glow(out, G, here, p.size_leds, P.tint, 1.3);
    if (P.moon) {
      const m = 4 * phi + k;
      glow(out, G, { x: here.x + 2.2 * Math.cos(m), y: here.y + 2.2 * Math.sin(m), z: here.z + 1.2 * Math.sin(m) }, 0.7, [190, 190, 210], 0.9);
    }
  });
  return settle(out);
}

export default {
  id: 'orbits',
  mood: 'calm',
  defaults: ORBITS,
  colors: orbits,
};
