/* What is not needles: wood, walls, baubles. Each corner has its own colour. */
import * as THREE from '../../vendor/three/three.module.min.js';

export function tinted(geometry, colour) {
  const n = geometry.attributes.position.count;
  const a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set(colour, i * 3);
  geometry.setAttribute('tint', new THREE.BufferAttribute(a, 3));
  return geometry;
}
/** Several geometries as one: { position, normal, tint }. */
export function merged(parts) {
  const out = {};
  for (const name of ['position', 'normal', 'tint']) {
    out[name] = new Float32Array(parts.reduce((n, g) => n + g.attributes[name].array.length, 0));
    let at = 0;
    for (const g of parts) {
      out[name].set(g.attributes[name].array, at);
      at += g.attributes[name].array.length;
    }
  }
  return out;
}
