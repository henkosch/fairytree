/* The tree in 3D: a fir in the corner of a dark room, lit only by its strings.
 *
 *   const view = createView(box);
 *   view.setLayout(layout);
 *   view.play(effect, params);
 *
 * The first tree shows its lights at once; the fir grows around them as it gets
 * ready (tree3d/fir.js), so the page never waits for it. Another tree takes the
 * place of the one before when it has grown; until then that one plays on.
 */
import * as THREE from '../vendor/three/three.module.min.js';
import { OrbitControls } from '../vendor/three/OrbitControls.js';
import { drawer, stringsOf, useTree } from '../effects/draw.js';
import { FOLIAGE, LIGHTS, TONE, createLight } from './tree3d/light.js';
import { CENTER, HEIGHT, TINT_SCALE, fit, tinted } from './tree3d/fir.js';
import { createBulbs } from './tree3d/bulbs.js';
import { factor } from '../shared/dimmer.js';

const FPS = 30; // the strings get this many frames a second, so the picture steps the same way
const SWITCH_S = 1; // blending into another effect, as on the real tree
const TUNE_S = 0.4; // blending into new settings
const FADE_MS = 400; // from one tree to another
const WALL_GAIN = 0.0035;
const FOV = 42;

// The cards' videos show the tree from here, in this size.
const FILM = { width: 540, height: 720, place: [3.35, 1.25, 3.15], at: [0.95, 0.98, 0.95] };

export function createView(box) {
  // ------------------------------------------------------------ the room
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  box.prepend(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x020202);
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 30);
  // In a small box, on a phone, a step closer.
  const small = box.clientHeight < 500;
  camera.position.set(...(small ? [3.55, 1.4, 3.35] : [3.9, 1.5, 3.7]));
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(CENTER.x, small ? 1.06 : 1.0, CENTER.z);
  controls.enableDamping = true;
  controls.minDistance = 1.2;
  controls.maxDistance = 7;
  controls.maxPolarAngle = 1.55;
  controls.minAzimuthAngle = 0.05;
  controls.maxAzimuthAngle = 1.52;
  controls.enablePan = false;

  const light = createLight();
  const wallMaterial = light.material(WALL_GAIN, 0);
  for (const [geometry, position, rotation, colour] of [
    [new THREE.PlaneGeometry(5, 5), [0, 2.5, 2.5], [0, Math.PI / 2, 0], [0.8, 0.78, 0.74]],
    [new THREE.PlaneGeometry(5, 5), [2.5, 2.5, 0], [0, 0, 0], [0.8, 0.78, 0.74]],
    [new THREE.PlaneGeometry(5, 5), [2.5, 0, 2.5], [-Math.PI / 2, 0, 0], [0.3, 0.22, 0.16]],
  ]) {
    const m = new THREE.Mesh(tinted(geometry, colour), wallMaterial);
    m.position.set(...position);
    m.rotation.set(...rotation);
    scene.add(m);
  }

  // What stands in front of the bulbs, drawn only into a depth picture: the
  // rays of a bulb show as much as the bulb itself peeks out of the branches.
  const occluders = new THREE.Scene();
  const hide = new THREE.MeshBasicMaterial({ colorWrite: false, side: THREE.DoubleSide });
  const depthPicture = new THREE.WebGLRenderTarget(2, 2);
  depthPicture.depthTexture = new THREE.DepthTexture(2, 2);
  depthPicture.depthTexture.type = THREE.UnsignedIntType;

  // ------------------------------------------------------------- the fir
  // Each needle is lit by the four LEDs nearest to it, so every bulb glows in
  // the branches around it, and the rest of the tree catches the light of the
  // clusters.
  const firMaterial = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      ...light.uniforms,
      uLed: { value: null },
      uLeds: { value: 1 },
      uK: { value: 0.0075 },
      uNear: { value: 0.008 },
      uAlpha: { value: 1 },
    },
    vertexShader: `
      attribute vec4 tint; attribute vec4 near; attribute vec4 nearW;
      uniform vec3 uL[${LIGHTS}]; uniform vec3 uC[${LIGHTS}]; uniform sampler2D uLed;
      uniform float uLeds, uAmb, uK, uNear; varying vec3 vC;
      ${FOLIAGE}
      vec3 led(float i){ return texture2D(uLed, vec2((i + 0.5) / uLeds, 0.5)).rgb; }
      void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vec3 n = normalize(mat3(modelMatrix) * normal);
        float ao = tint.a; vec3 acc = vec3(0.0);
        for (int i = 0; i < ${LIGHTS}; i++) { vec3 d = uL[i] - w.xyz; float r2 = dot(d, d);
          acc += uC[i] * (0.55 + 0.45 * abs(dot(n, d * inversesqrt(r2)))) / (r2 + 0.05) * through(w.xyz, uL[i]); }
        vec3 nearL = led(near.x) * nearW.x + led(near.y) * nearW.y + led(near.z) * nearW.z + led(near.w) * nearW.w;
        vC = tint.rgb / ${TINT_SCALE}.0 * (uAmb * ao * vec3(1.0, 0.9, 0.78) + uK * acc * (0.4 + 0.6 * ao) + uNear * nearL);
        gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `
      uniform float uAlpha; varying vec3 vC; ${TONE}
      void main(){ vec3 c = gl_FrontFacing ? vC : vC * vec3(1.1, 1.35, 1.5); gl_FragColor = vec4(tone(c), uAlpha); }`,
  });
  const solidMaterial = light.material(0.006, 0.3, true);
  const waiting = []; // pieces that have grown but are not up yet: one in a frame
  let share = 1; // how much of the needles is drawn: half on a slow phone
  function addPiece({ needles, solid, last }) {
    if (needles) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(needles.position, 3));
      g.setAttribute('normal', new THREE.BufferAttribute(needles.normal, 4, true));
      g.setAttribute('tint', new THREE.BufferAttribute(needles.tint, 4, true));
      g.setAttribute('near', new THREE.BufferAttribute(needles.near, 4));
      g.setAttribute('nearW', new THREE.BufferAttribute(needles.nearW, 4));
      add(g, firMaterial);
    }
    if (solid) {
      const g = new THREE.BufferGeometry();
      for (const name of ['position', 'normal', 'tint'])
        g.setAttribute(name, new THREE.BufferAttribute(solid[name], 3));
      add(g, solidMaterial);
    }
    thin();
    last?.();
  }
  // The fir before stands until the new one has grown; the very first one comes
  // out of the dark as a whole, too, not from the bottom up. What grows is
  // handed to the graphics card already, piece by piece, but none of it is drawn.
  let standing = [];
  let growing = [];
  function add(geometry, material) {
    const seen = new THREE.Mesh(geometry, material);
    const hidden = new THREE.Mesh(geometry, hide);
    scene.add(seen);
    occluders.add(hidden);
    growing.push(seen, hidden);
    seen.position.y = hidden.position.y = (coming ?? up).looks.base;
  }
  function fell(meshes) {
    for (const m of meshes) {
      m.parent.remove(m);
      m.geometry.dispose();
    }
  }
  function grownUp() {
    const next = coming;
    fade();
    if (next) {
      putUp(next);
      box.classList.remove('growing');
    }
    fell(standing);
    standing = growing;
    growing = [];
    thin();
    next?.play?.();
  }
  function thin() {
    const drawn = g => (g.attributes.nearW ? 3 * Math.ceil((g.attributes.position.count / 3) * share) : Infinity);
    for (const m of standing) m.geometry.setDrawRange(0, drawn(m.geometry));
    for (const m of growing) m.geometry.setDrawRange(0, 0);
    moved = true;
  }

  // ------------------------------------------------------------- the LEDs
  /** How it looks: `kind` is one of FIRS (tree3d/fir.js) or 'none' for the lights
   * alone, `high` its height (tree3d/fir.js, fit), `base` how high above the floor it stands. */
  const USUAL = { kind: 'nordmann', baubles: true, high: HEIGHT, base: 0 };
  // The tree in the picture, and the one that takes its place when it has grown.
  let up = null;
  let coming = null;
  let worker = null;
  let grown = null;

  function treeOf(layout, looks) {
    const leds = stringsOf(layout);
    const bare = looks.kind === 'none';
    const { shape, leds: places } = fit(leds, bare ? { high: looks.high } : looks);
    const count = places.flat().length;
    const bulbs = createBulbs(places, camera, depthPicture.depthTexture, { bare });
    bulbs.object.position.y = looks.base;
    // Every LED's colour, for the needles right next to it.
    const ledPicture = new THREE.DataTexture(new Uint8Array(count * 4), count, 1, THREE.RGBAFormat);
    ledPicture.magFilter = ledPicture.minFilter = THREE.NearestFilter;
    return {
      layout,
      looks,
      bare,
      shape,
      places,
      count,
      sizes: leds.map(s => s.length),
      bulbs,
      ledPicture,
      lit: new Float32Array(count * 3),
    };
  }
  function drop(one) {
    scene.remove(one.bulbs.object);
    one.bulbs.dispose();
    one.ledPicture.dispose();
  }
  function setLayout(layout, { atOnce = false, ...looks } = {}) {
    const next = treeOf(layout, { ...USUAL, ...looks });
    worker?.terminate();
    worker = null;
    waiting.length = 0;
    fell(growing);
    growing = [];
    if (coming) drop(coming);
    coming = null;
    const whole = up && (up.bare || standing.length);
    if (whole && !next.bare && !(atOnce && standing.length)) coming = next;
    else putUp(next);
    box.classList.toggle('growing', !!coming);
    if (next.bare) {
      fell(standing);
      standing = [];
      grown = Promise.resolve();
      return;
    }
    grown = new Promise(done => {
      worker = new Worker(new URL('./tree3d/fir-worker.js', import.meta.url), { type: 'module' });
      worker.onmessage = ({ data }) => {
        waiting.push(
          data === 'grown'
            ? {
                last() {
                  worker.terminate();
                  worker = null;
                  grownUp();
                  done();
                },
              }
            : data,
        );
      };
      worker.postMessage({
        shape: next.shape,
        leds: next.bulbs.places,
        dress: { kind: next.looks.kind, baubles: next.looks.baubles },
      });
    });
  }
  /** From now on this is the tree in the picture, and the one the effects draw on. What plays goes on. */
  function putUp(next) {
    useTree(next.layout);
    if (up) drop(up);
    up = next;
    coming = null;
    light.setTree(up.shape, up.places, { base: up.looks.base, needles: !up.bare });
    scene.add(up.bulbs.object);
    putTable(up.looks.base);
    firMaterial.uniforms.uLed.value = up.ledPicture;
    firMaterial.uniforms.uLeds.value = up.count;
    resize();
    shown = shownFrame = leaving = null;
    if (playing) playing.draw = drawers(playing.effect, playing.params);
  }
  /** What the canvas shows at this moment lies over it and fades away. */
  function fade() {
    const { canvas } = renderer.getContext();
    const still = document.createElement('canvas');
    if (before || !canvas.width) return;
    still.className = 'fading';
    still.width = canvas.width;
    still.height = canvas.height;
    still.getContext('2d').drawImage(canvas, 0, 0);
    canvas.after(still);
    still.animate([{ opacity: 1 }, { opacity: 0 }], { duration: FADE_MS, easing: 'ease-in-out' }).onfinish = () =>
      still.remove();
  }
  /** A small tree stands on a table, not on the floor. */
  let table = [];
  function putTable(high) {
    fell(table);
    table = [];
    if (!high) return;
    for (const [geometry, y] of [
      [new THREE.CylinderGeometry(0.36, 0.36, 0.03, 40), high - 0.015],
      [new THREE.CylinderGeometry(0.035, 0.05, high - 0.03, 12), (high - 0.03) / 2],
      [new THREE.CylinderGeometry(0.2, 0.22, 0.03, 24), 0.015],
    ]) {
      tinted(geometry, [0.22, 0.13, 0.075]);
      for (const [where, material] of [
        [scene, wallMaterial],
        [occluders, hide],
      ]) {
        const m = new THREE.Mesh(geometry, material);
        m.position.set(CENTER.x, y, CENTER.z);
        where.add(m);
        table.push(m);
      }
    }
  }
  function paint(pictures) {
    const { sizes, lit, bulbs, ledPicture } = up;
    let i = 0;
    sizes.forEach((size, s) => {
      for (let k = 0; k < size; k++, i++) {
        const [r, g, b] = darker(pictures[s]?.[k] || [0, 0, 0]);
        const o = i * 3;
        const q = i * 4;
        lit[o] = r / 255;
        lit[o + 1] = g / 255;
        lit[o + 2] = b / 255;
        bulbs.set(i, lit[o], lit[o + 1], lit[o + 2]);
        ledPicture.image.data[q] = r;
        ledPicture.image.data[q + 1] = g;
        ledPicture.image.data[q + 2] = b;
      }
    });
    ledPicture.needsUpdate = true;
    bulbs.changed();
    light.shine(lit);
  }

  // The overall brightness glides to a new level within a moment.
  const DIM_S = 0.6;
  let level = 1;
  let dimming = null;
  function dims() {
    if (!dimming) return false;
    const w = Math.min(1, (performance.now() / 1000 - dimming.from) / DIM_S);
    level = dimming.was + (dimming.to - dimming.was) * w * w * (3 - 2 * w);
    if (w === 1) dimming = null;
    return true;
  }
  function darker(px) {
    if (before || level >= 1) return px; // a film shows it as it is
    const by = factor(Math.max(px[0], px[1], px[2]), level);
    return px.map(v => v * by);
  }

  // ------------------------------------------------------------- playback
  // What plays: { effect, params, draw: [one drawer per string], start }, on
  // the clock of performance.now(). `leaving` is what it is blending out of.
  let playing = null;
  let leaving = null;
  let pausedAt = null;
  let shown = null;
  let shownFrame = null;
  const clock = () => (pausedAt ?? performance.now()) / 1000;
  const drawers = (effect, params) => up.sizes.map((_, s) => drawer(effect, params, s + 1));
  const frameOf = show => {
    const t = Math.floor(Math.max(0, clock() - show.start) * FPS) / FPS;
    return show.draw.map(draw => draw(t));
  };

  function resume() {
    // Everything goes on from where it stood.
    const stood = (performance.now() - pausedAt) / 1000;
    pausedAt = null;
    for (const show of [playing, leaving]) if (show?.start !== undefined) show.start += stood;
    if (leaving) leaving.from += stood;
  }
  /** Plays an effect. Another one blends in over a second and starts at
   * `at` seconds; the same one takes over the new settings where it is now,
   * unless `at` moves it. A paused picture goes on. One that was worked out
   * for certain strings (`leds`, how many LEDs each has) waits for its tree. */
  function play(effect, params = {}, { at, blend } = {}) {
    if (pausedAt !== null) resume();
    if (coming) {
      const asked = clock();
      const waits = effect.leds?.join() === coming.sizes.join();
      coming.play = waits
        ? () => play(effect, params, { at: at === undefined ? at : at + clock() - asked, blend })
        : null;
      if (waits) return;
    }
    const same = playing?.effect === effect;
    const next = { effect, params, draw: drawers(effect, params) };
    next.start = at === undefined && same ? playing.start : clock() - (at || 0);
    // Tapped again while still blending: go on from the picture as it is. While
    // a slider is dragged the running short blend goes on instead of starting over.
    if (playing && !(same && leaving))
      leaving = {
        ...(leaving ? { picture: shown } : playing),
        from: clock(),
        lasts: blend ?? (same ? TUNE_S : SWITCH_S),
      };
    playing = next;
    shownFrame = null;
  }
  function step() {
    if (!playing) return false;
    const frame = Math.floor((clock() - playing.start) * FPS);
    if (!dims() && frame === shownFrame) return false;
    shownFrame = frame;
    let pictures = frameOf(playing);
    if (pictures.includes(null)) {
      // A program in a box that has no picture yet: what was before goes on.
      if (!leaving) return false;
      leaving.from = clock();
      pictures = leaving.picture || frameOf(leaving);
    } else if (leaving) {
      const w = leaving.lasts > 0 ? Math.min(1, (clock() - leaving.from) / leaving.lasts) : 1;
      const keep = 1 - w * w * (3 - 2 * w);
      if (keep <= 0) leaving = null;
      else {
        const old = leaving.picture || frameOf(leaving);
        pictures = pictures.map((leds, s) =>
          leds.map((px, i) => {
            const was = old[s]?.[i] || px;
            return px.map((v, c) => v + (was[c] - v) * keep);
          }),
        );
      }
    }
    shown = pictures;
    paint(pictures);
    return true;
  }

  // On the first visit the graphics card needs a while to get each kind of
  // surface ready. The room and the lights come first; those of the fir follow
  // one in a frame, so the lights never stand still for long.
  const unprepared = [firMaterial, solidMaterial, hide];
  function prepareNext() {
    renderer.compile(new THREE.Scene().add(new THREE.Mesh(new THREE.BufferGeometry(), unprepared.shift())), camera);
  }

  // ------------------------------------------------------------- drawing
  // Only when something changed: a new frame of the lights, or the viewer moved.
  let visible = true;
  let moved = true;
  let wanted = 0;
  let before = null; // while it is filmed: how the viewer had it
  function loop(now) {
    wanted = visible ? requestAnimationFrame(loop) : 0;
    const turned = controls.update();
    if (!up || !(step() || turned || moved || waiting.length)) return;
    moved = false;
    renderer.setRenderTarget(depthPicture);
    renderer.render(occluders, camera);
    renderer.setRenderTarget(null);
    renderer.render(scene, camera);
    if (unprepared.length) prepareNext();
    else if (waiting.length) addPiece(waiting.shift());
    keepPace(now);
  }

  // A slow phone gets fewer pixels, then fewer needles, until it keeps up.
  const LEVELS = [
    { ratio: 2, share: 1 },
    { ratio: 1.5, share: 1 },
    { ratio: 1.25, share: 0.5 },
    { ratio: 1, share: 0.5 },
  ];
  const ratios = LEVELS.map(l => Math.min(devicePixelRatio, l.ratio));
  let looked = {};
  let rung = 0;
  let last = 0;
  let frames = 0;
  let spent = 0;
  const measureAgain = () => {
    last = frames = spent = 0;
  };
  document.addEventListener('visibilitychange', measureAgain);
  function keepPace(now) {
    if (last) {
      frames++;
      spent += now - last;
    }
    last = now;
    if (before || worker || pausedAt !== null) return measureAgain(); // still growing, or standing still
    if (frames < 45 && spent < 2500) return;
    if (spent / frames > 45 && rung < LEVELS.length - 1) {
      do rung++;
      while (
        rung < LEVELS.length - 1 &&
        ratios[rung] === ratios[rung - 1] &&
        LEVELS[rung].share === LEVELS[rung - 1].share
      );
      share = LEVELS[rung].share;
      thin();
      resize();
    }
    measureAgain();
  }
  let sized = '';
  function resize() {
    const w = before ? FILM.width : box.clientWidth;
    const h = before ? FILM.height : box.clientHeight;
    if (!w || !h || !up) return;
    const size = [w, h, before ? 1 : ratios[rung]];
    // Setting the size wipes the canvas, even if it is the same.
    if (size.join() !== sized) {
      renderer.setPixelRatio(size[2]);
      renderer.setSize(w, h, false);
      sized = size.join();
    }
    camera.aspect = w / h;
    // On a narrow screen look wider, so the whole tree stays in the picture.
    const half = Math.tan((FOV * Math.PI) / 360) * Math.max(1, 0.72 / camera.aspect);
    camera.fov = (Math.atan(half) * 360) / Math.PI;
    camera.updateProjectionMatrix();
    // The depth picture for the rays: half the resolution is plenty.
    const ratio = renderer.getPixelRatio();
    const dw = Math.max(2, Math.round((w * ratio) / 2));
    const dh = Math.max(2, Math.round((h * ratio) / 2));
    depthPicture.setSize(dw, dh);
    up.bulbs.resize((h * ratio) / (2 * half), dw, dh);
    moved = true;
  }
  new ResizeObserver(resize).observe(box);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    measureAgain();
    if (visible && !wanted) wanted = requestAnimationFrame(loop);
  }).observe(box);

  return {
    play,
    /** Another tree: { strings: [{ points: [[x, y, z], ...] }, ...] }, and how it looks: any of { kind, baubles,
     * high, base }, see USUAL. What plays goes on: on the one before until the new one has grown. With
     * `atOnce`, for a slider, the new lights hang in the fir before until then. */
    setLayout,
    /** Resolves when the fir has grown. */
    ready: () => grown,
    /** Seconds since the playing effect started. */
    seconds: () => (playing ? clock() - playing.start : 0),
    get paused() {
      return pausedAt !== null;
    },
    pause(on) {
      if (on === (pausedAt !== null)) return;
      if (on) pausedAt = performance.now();
      else resume();
      shownFrame = null;
    },
    /** The overall brightness, 0..1. */
    dim(to) {
      if (to !== (dimming?.to ?? level)) dimming = { was: level, to, from: performance.now() / 1000 };
    },
    /** The bare tree, always from the same place and in the same size, until it is switched off. */
    film(on) {
      if (on === !!before) return;
      if (on) {
        before = { place: camera.position.toArray(), at: controls.target.toArray(), looked, share };
        share = 1;
        leaving = null;
        shownFrame = null;
        this.look({});
        this.lookFrom(FILM.place, FILM.at);
      } else {
        const was = before;
        before = null;
        share = was.share;
        this.look(was.looked);
        this.lookFrom(was.place, was.at);
      }
      controls.enabled = !on;
      thin();
      resize();
      measureAgain();
    },
    /** The picture's own settings, nothing to do with the lights: 1 is as designed. */
    look(settings) {
      const { walls = 1, room = 1, fir: seen = 1 } = (looked = settings);
      wallMaterial.uniforms.uK.value = WALL_GAIN * walls;
      light.uniforms.uAmb.value = 0.006 * room;
      firMaterial.uniforms.uAlpha.value = seen;
      firMaterial.transparent = seen < 1;
      firMaterial.depthWrite = seen >= 1;
      firMaterial.needsUpdate = true;
      moved = true;
    },
    /** Looks from a place at a point, both [x, y, z] in metres. */
    lookFrom(place, at) {
      camera.position.set(...place);
      controls.target.set(...at);
      controls.update();
      moved = true;
    },
    canvas: renderer.domElement,
  };
}
