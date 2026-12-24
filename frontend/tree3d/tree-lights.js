/* The lights of one tree: where its LEDs are on the 3D tree, and their colours. */
import * as THREE from '../vendor/three/three.module.min.js';
import { stringsOf } from '../../effects/engine/draw.js';
import { createBulbs } from './bulbs.js';
import { fit } from './fit.js';

/** `looks` as in view.setLayout, every value of it; `camera` and `depth` as in createBulbs. */
export function createTreeLights(layout, looks, { camera, depth }) {
  const strings = stringsOf(layout);
  const isBare = looks.kind === 'none';
  const { shape, leds: places } = fit(strings, isBare ? { high: looks.high } : looks);
  const count = places.flat().length;
  const bulbs = createBulbs(places, camera, depth, { bare: isBare });
  bulbs.object.position.y = looks.base;
  // Every LED's colour, for the needles right next to it.
  const picture = new THREE.DataTexture(new Uint8Array(count * 4), count, 1, THREE.RGBAFormat);
  picture.magFilter = picture.minFilter = THREE.NearestFilter;
  const lit = new Float32Array(count * 3);

  return {
    layout,
    looks,
    isBare,
    shape,
    places,
    count,
    /** How many LEDs each string has. */
    sizes: strings.map(leds => leds.length),
    bulbs,
    picture,
    /** Shows these colours: `pictures` has a list of [r, g, b] for every string, and `dimmed` makes each as bright
     * as it is seen. Returns all of them for the light in the room, three numbers from 0 to 1 for each. */
    show(pictures, dimmed) {
      const { data } = picture.image;
      let i = 0;
      strings.forEach((leds, s) => {
        for (let k = 0; k < leds.length; k++, i++) {
          const [r, g, b] = dimmed(pictures[s]?.[k] || [0, 0, 0]);
          const at = i * 3;
          lit[at] = r / 255;
          lit[at + 1] = g / 255;
          lit[at + 2] = b / 255;
          bulbs.set(i, lit[at], lit[at + 1], lit[at + 2]);
          data[i * 4] = r;
          data[i * 4 + 1] = g;
          data[i * 4 + 2] = b;
        }
      });
      picture.needsUpdate = true;
      bulbs.changed();
      return lit;
    },
    dispose() {
      bulbs.dispose();
      picture.dispose();
    },
  };
}
