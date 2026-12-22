import { TAU, mod, smooth } from '../lib/math.js';
import { tree, ZTOP, geo, onSecond } from '../lib/tree.js';
import { settle } from '../lib/light.js';

// Shows how true the map is: thin surfaces of light pass through the
// tree one after another. With a good map each is a clean ring or band.
//   a level plane rising, cyan          a vertical plane crossing, magenta
//   a vertical plane crossing the other way, gold
//   a half plane turning round the trunk like a lighthouse beam, green
//   a ball growing from the middle, white
const SPACE = { width_leds: 1.0, step_s: 5, level: [0, 200, 255], cross_1: [255, 0, 170], cross_2: [255, 170, 0], beam: [40, 255, 60], ball: [255, 235, 210] };
function space(t, p) {
  const G = geo(p), step = Math.floor(t / p.step_s), u = mod(t, p.step_s) / p.step_s;
  const reach = Math.max(...tree.map(L => Math.hypot(L[2], L[3]))) + 1, mid = ZTOP / 2;
  const ease = smooth(u), w = p.width_leds;
  const band = d => Math.exp(-0.5 * (d / w) ** 2);
  return settle(G.map(([, , x, y, z]) => {
    let tint, v;
    switch (mod(step, 5)) {
      case 0: tint = p.level; v = band(z - (-2 + (ZTOP + 4) * ease)); break;
      case 1: tint = p.cross_1; v = band(x - (-reach + 2 * reach * ease)); break;
      case 2: tint = p.cross_2; v = band(y - (-reach + 2 * reach * ease)); break;
      case 3: {
        // Distance from the beam: a half plane from the trunk outwards.
        const turn = TAU * u, along = x * Math.cos(turn) + y * Math.sin(turn);
        const across = -x * Math.sin(turn) + y * Math.cos(turn);
        tint = p.beam; v = along > 0 ? band(across) : 0; break;
      }
      default: tint = p.ball; v = band(Math.hypot(x, y, z - mid) - (mid + 2) * ease);
    }
    return tint.map(c => c * v);
  }));
}

export default {
  id: 'space',
  defaults: SPACE,
  colors: space,
  second: onSecond,
};
