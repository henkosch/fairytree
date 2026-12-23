/* The fir in the picture, and the one that grows to take its place. The one before
 * stands until the new one has grown; the very first one comes out of the dark as a
 * whole, too, not from the bottom up. What grows is handed to the graphics card
 * already, piece by piece, but none of it is drawn.
 */
import * as THREE from '../../vendor/three/three.module.min.js';

const attribute = (values, size, isByte) => new THREE.BufferAttribute(values, size, isByte);
function needlesOf({ position, normal, tint, near, nearW }) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', attribute(position, 3));
  geometry.setAttribute('normal', attribute(normal, 4, true));
  geometry.setAttribute('tint', attribute(tint, 4, true));
  geometry.setAttribute('near', attribute(near, 4));
  geometry.setAttribute('nearW', attribute(nearW, 4));
  return geometry;
}
function solidOf(piece) {
  const geometry = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'tint']) geometry.setAttribute(name, attribute(piece[name], 3));
  return geometry;
}
const isNeedles = geometry => !!geometry.attributes.nearW;

/** `place(geometry, material, [x, y, z])` puts something up and returns its meshes, `remove(meshes)` takes them
 * away. `needles` and `solid` are the materials. */
export function openGrowing({ place, remove, needles, solid }) {
  let standing = [];
  let growing = [];
  let worker = null;
  let growth = null; // while one grows: { over, finish(), end() }, `over` resolves when it ends, however it does
  const waiting = []; // pieces that have grown but are not up yet: one in a frame
  let share = 1; // how much of the needles is drawn

  function stop() {
    worker?.terminate();
    worker = null;
  }
  function thin() {
    for (const { geometry } of standing) {
      const all = geometry.attributes.position.count;
      geometry.setDrawRange(0, isNeedles(geometry) ? 3 * Math.ceil((all / 3) * share) : Infinity);
    }
    for (const { geometry } of growing) geometry.setDrawRange(0, 0);
  }
  function fell() {
    remove(standing);
    standing = [];
  }
  return {
    get stands() {
      return standing.length > 0;
    },
    /** Whether the worker is still at it. */
    get isBusy() {
      return worker !== null;
    },
    /** Whether there is a piece to be put up. */
    get isWaiting() {
      return waiting.length > 0;
    },
    /** Resolves when the newest one has grown, also if another tree was chosen meanwhile. */
    async ready() {
      while (growth) await growth.over;
    },
    /** Nothing grows any more, and what had grown is gone. */
    stop() {
      stop();
      waiting.length = 0;
      remove(growing);
      growing = [];
      growth?.end();
    },
    /** Takes the fir away. */
    fell,
    /** Grows one for these LEDs, `base` metres above the floor; `shape` as from fit() (fit.js), `leds` and `dress`
     * as in fir.js. `grown(swap)` is called when it is ready: swap() puts it in the place of the one before. */
    grow({ shape, leds, dress, base }, grown) {
      let resolve;
      const over = new Promise(done => {
        resolve = done;
      });
      function end() {
        growth = null;
        resolve();
      }
      function finish() {
        stop();
        grown(() => {
          remove(standing);
          standing = growing;
          growing = [];
          thin();
        });
        end();
      }
      growth = { over, end, finish };
      worker = new Worker(new URL('./fir-worker.js', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data }) => waiting.push(data === 'grown' ? 'grown' : { ...data, base });
      worker.postMessage({ shape, leds, dress });
    },
    /** Puts the next piece up. */
    addNext() {
      const piece = waiting.shift();
      if (piece === 'grown') return growth.finish();
      const at = [0, piece.base, 0];
      if (piece.needles) growing.push(...place(needlesOf(piece.needles), needles, at));
      if (piece.solid) growing.push(...place(solidOf(piece.solid), solid, at));
      thin();
    },
    /** Draws only this share of the needles: half on a slow phone. */
    thinTo(wanted) {
      share = wanted;
      thin();
    },
  };
}
