/* What stands around the tree: the corner of the room, and a table under a small tree. */
import * as THREE from '../vendor/three/three.module.min.js';
import { CENTER } from './fit.js';
import { tinted } from './solid.js';

const WALL_GAIN = 0.0035;
const WALL = [0.8, 0.78, 0.74];
const FLOOR = [0.3, 0.22, 0.16];
const WOOD = [0.22, 0.13, 0.075];

/** Puts the walls and the floor into the scene. `light` is that of the view (light.js), `place(mesh)` puts
 * something up that also stands in front of the bulbs, and `remove(meshes)` takes it away again. */
export function createRoom({ scene, light, place, remove }) {
  const material = light.material(WALL_GAIN, 0), sides = [];
  for (const [position, rotation, colour] of [
    [[0, 2.5, 2.5], [0, Math.PI / 2, 0], WALL],
    [[2.5, 2.5, 0], [0, 0, 0], WALL],
    [[2.5, 0, 2.5], [-Math.PI / 2, 0, 0], FLOOR],
  ]) {
    const side = new THREE.Mesh(tinted(new THREE.PlaneGeometry(5, 5), colour), material);
    side.position.set(...position);
    side.rotation.set(...rotation);
    scene.add(side);
    sides.push(side);
  }

  let table = [];
  return {
    /** How light the walls are: 1 is as designed. Null: there are none. */
    lightWalls(share) {
      material.uniforms.uK.value = WALL_GAIN * share;
      for (const side of sides) side.visible = share !== null;
    },
    /** A small tree stands on a table that is so high, not on the floor; 0 takes the table away. */
    putTable(high) {
      remove(table);
      table = [];
      if (!high) return;
      for (const [geometry, y] of [
        [new THREE.CylinderGeometry(0.36, 0.36, 0.03, 40), high - 0.015],
        [new THREE.CylinderGeometry(0.035, 0.05, high - 0.03, 12), (high - 0.03) / 2],
        [new THREE.CylinderGeometry(0.2, 0.22, 0.03, 24), 0.015],
      ]) {
        table.push(...place(tinted(geometry, WOOD), material, [CENTER.x, y, CENTER.z]));
      }
    },
  };
}
