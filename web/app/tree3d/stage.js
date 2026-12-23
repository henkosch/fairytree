/* The picture itself: the canvas, the camera that somebody turns around the tree,
 * and what is drawn. It knows nothing of trees and lights.
 */
import * as THREE from '../../vendor/three/three.module.min.js';
import { OrbitControls } from '../../vendor/three/OrbitControls.js';
import { CENTER } from './fir.js';

const FADE_MS = 400; // from one tree to another
const FOV = 42; // degrees
const NARROW = 0.72; // width by height: in a picture that is narrower the whole tree would not fit any more

function createCamera(box, canvas) {
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 30);
  // In a small box, on a phone, a step closer.
  const isSmall = box.clientHeight < 500;
  camera.position.set(...(isSmall ? [3.55, 1.4, 3.35] : [3.9, 1.5, 3.7]));
  const controls = new OrbitControls(camera, canvas);
  controls.target.set(CENTER.x, isSmall ? 1.06 : 1.0, CENTER.z);
  controls.enableDamping = true;
  controls.minDistance = 1.2;
  controls.maxDistance = 7;
  controls.maxPolarAngle = 1.55;
  controls.minAzimuthAngle = 0.05;
  controls.maxAzimuthAngle = 1.52;
  controls.enablePan = false;
  return { camera, controls };
}

export function createStage(box) {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  const canvas = renderer.domElement;
  box.prepend(canvas);
  const { camera, controls } = createCamera(box, canvas);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x020202);
  // What stands in front of the bulbs, drawn only into a depth picture: the
  // rays of a bulb show as much as the bulb itself peeks out of the branches.
  const occluders = new THREE.Scene();
  const hidden = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });
  const depthPicture = new THREE.WebGLRenderTarget(2, 2);
  depthPicture.depthTexture = new THREE.DepthTexture(2, 2);
  depthPicture.depthTexture.type = THREE.UnsignedIntType;
  let sized = '';

  return {
    canvas,
    scene,
    camera,
    /** The depth picture, and the material that is drawn only into it. */
    depth: depthPicture.depthTexture,
    hidden,
    /** Puts something up that also stands in front of the bulbs. Returns its meshes. */
    place(geometry, material, position) {
      const seen = new THREE.Mesh(geometry, material);
      const before = new THREE.Mesh(geometry, hidden);
      seen.position.set(...position);
      before.position.set(...position);
      scene.add(seen);
      occluders.add(before);
      return [seen, before];
    },
    /** Takes away what place() returned. */
    remove(meshes) {
      for (const mesh of meshes) {
        mesh.parent.remove(mesh);
        mesh.geometry.dispose();
      }
    },
    draw() {
      renderer.setRenderTarget(depthPicture);
      renderer.render(occluders, camera);
      renderer.setRenderTarget(null);
      renderer.render(scene, camera);
    },
    /** Gets the graphics card ready for a material. */
    prepare(material) {
      renderer.compile(new THREE.Scene().add(new THREE.Mesh(new THREE.BufferGeometry(), material)), camera);
    },
    /** The picture gets this size, with so many pixels for one of the page. Returns what the bulbs have to know
     * (bulbs.js, resize). */
    setSize(width, height, ratio) {
      // Setting the size wipes the canvas, even if it is the same.
      const size = [width, height, ratio].join();
      if (size !== sized) {
        renderer.setPixelRatio(ratio);
        renderer.setSize(width, height, false);
        sized = size;
      }
      camera.aspect = width / height;
      // On a narrow screen look wider, so the whole tree stays in the picture.
      const half = Math.tan((FOV * Math.PI) / 360) * Math.max(1, NARROW / camera.aspect);
      camera.fov = (Math.atan(half) * 360) / Math.PI;
      camera.updateProjectionMatrix();
      // The depth picture for the rays: half the resolution is plenty.
      const depthWidth = Math.max(2, Math.round((width * ratio) / 2));
      const depthHeight = Math.max(2, Math.round((height * ratio) / 2));
      depthPicture.setSize(depthWidth, depthHeight);
      return { pixels: (height * ratio) / (2 * half), depthWidth, depthHeight };
    },
    /** Lets the camera swing out. Returns whether it has moved. */
    turn: () => controls.update(),
    /** Whether somebody can turn it. */
    mayTurn(on) {
      controls.enabled = on;
    },
    /** From where to where one looks: { from, at }, both [x, y, z] in metres. */
    whereFrom: () => ({ from: camera.position.toArray(), at: controls.target.toArray() }),
    lookFrom({ from, at }) {
      camera.position.set(...from);
      controls.target.set(...at);
      controls.update();
    },
    /** What the picture shows at this moment lies over it and fades away. */
    fadeAway() {
      if (!canvas.width) return;
      const still = document.createElement('canvas');
      still.className = 'fading';
      still.width = canvas.width;
      still.height = canvas.height;
      still.getContext('2d').drawImage(canvas, 0, 0);
      canvas.after(still);
      const fading = still.animate([{ opacity: 1 }, { opacity: 0 }], { duration: FADE_MS, easing: 'ease-in-out' });
      fading.onfinish = () => still.remove();
    },
  };
}
