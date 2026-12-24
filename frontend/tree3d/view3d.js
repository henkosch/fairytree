/* The tree in 3D: a fir in the corner of a dark room, lit only by its strings.
 *
 *   const view = createView(box);
 *   view.setLayout(layout);
 *   view.play(effect, params);
 *
 * The first tree shows its lights at once; the fir grows around them as it gets
 * ready (tree3d/growing.js), so the page never waits for it. Another tree takes the
 * place of the one before when it has grown; until then that one plays on.
 */
import { useTree } from '../../effects/engine/draw.js';
import { openBrightness } from './brightness.js';
import { createFirMaterial } from './fir-material.js';
import { HEIGHT } from './fit.js';
import { openGrowing } from './growing.js';
import { createLight } from './light.js';
import { openPace } from './pace.js';
import { openPlayback } from './playback.js';
import { createRoom } from './room.js';
import { createStage } from './stage.js';
import { createTreeLights } from './tree-lights.js';

const DARK = 0.006; // how light the room is without the strings

// The cards' videos show the tree from here, in this size.
const FILM = { width: 540, height: 720, from: [3.35, 1.25, 3.15], at: [0.95, 0.98, 0.95] };

/** How a tree looks: `kind` is one of FIRS (tree3d/kinds.js) or 'none' for the lights
 * alone, `high` its height (tree3d/fit.js), `base` how high above the floor it stands. */
const USUAL = { kind: 'nordmann', baubles: true, high: HEIGHT, base: 0 };

export function createView(box) {
  const stage = createStage(box);
  const { place, remove } = stage;
  const light = createLight();
  const firMaterial = createFirMaterial(light);
  const solidMaterial = light.material(0.006, 0.3, true);
  const room = createRoom({ scene: stage.scene, light, place, remove });
  const fir = openGrowing({ place, remove, needles: firMaterial.material, solid: solidMaterial });
  const playback = openPlayback();
  const brightness = openBrightness();
  const pace = openPace();

  // The tree in the picture (tree-lights.js), and the one that takes its place when it has grown.
  let up = null;
  let coming = null;
  let playThen = null; // plays what was asked for and fits only the one that is coming
  let filmed = null; // while it is filmed: how the viewer had it
  let shown = null; // the colours that are seen, for each string

  // ------------------------------------------------------ one tree after another
  function drop(tree) {
    stage.scene.remove(tree.bulbs.object);
    tree.dispose();
  }
  /** From now on this is the tree in the picture, and the one the effects draw on. What plays goes on. */
  function putUp(next) {
    useTree(next.layout);
    if (up) drop(up);
    up = next;
    coming = null;
    light.setTree(up.shape, up.places, { base: up.looks.base, needles: !up.isBare });
    stage.scene.add(up.bulbs.object);
    room.putTable(up.looks.base);
    firMaterial.setLeds(up.picture, up.count);
    resize();
    playback.setSizes(up.sizes);
  }
  /** The fir has grown; `swap()` puts it in the place of the one before. */
  function grown(swap) {
    if (!filmed) stage.fadeAway();
    if (coming) {
      putUp(coming);
      box.classList.remove('growing');
    }
    swap();
    const start = playThen;
    playThen = null;
    start?.();
  }
  function setLayout(layout, { atOnce = false, ...looks } = {}) {
    const next = createTreeLights(layout, { ...USUAL, ...looks }, stage);
    fir.stop();
    if (coming) drop(coming);
    coming = playThen = null;
    const isWhole = up && (up.isBare || fir.stands);
    if (isWhole && !next.isBare && !(atOnce && fir.stands)) coming = next;
    else putUp(next);
    box.classList.toggle('growing', !!coming);
    if (next.isBare) return fir.fell();
    const { kind, baubles, base } = next.looks;
    fir.grow({ shape: next.shape, leds: next.bulbs.places, dress: { kind, baubles }, base }, grown);
  }

  // --------------------------------------------------------------- what plays
  /** Plays an effect (playback.js). A paused picture goes on. One that was worked out for certain strings
   * (`leds`, how many LEDs each has) waits for its tree. */
  function play(effect, params = {}, { at = null, blend } = {}) {
    playback.goOn();
    if (coming) {
      const asked = playback.clock();
      const isForThatOne = effect.leds?.join() === coming.sizes.join();
      const startThen = () => (at === null ? null : at + playback.clock() - asked);
      playThen = isForThatOne ? () => play(effect, params, { at: startThen(), blend }) : null;
      if (isForThatOne) return;
    }
    playback.play(effect, params, { at, blend });
  }
  /** Shows the colours of this moment. Returns whether they are others than before. */
  function lightUp() {
    const pictures = playback.next({ again: brightness.glide() });
    if (!pictures) return false;
    shown = pictures;
    // A film shows it as it is.
    light.shine(up.show(pictures, filmed ? colour => colour : brightness.dimmed));
    return true;
  }

  // ------------------------------------------------------------------ drawing
  // On the first visit the graphics card needs a while to get each kind of
  // surface ready. The room and the lights come first; those of the fir follow
  // one in a frame, so the lights never stand still for long.
  const unprepared = [firMaterial.material, solidMaterial, stage.hidden];

  let isVisible = true;
  let tellSight = () => {};
  let isChanged = true; // something else than the lights: the viewer moved, or the room is another one
  let asked = 0; // the number of the frame that was asked for
  /** Draws only when something changed. */
  function drawFrame(now) {
    asked = isVisible ? requestAnimationFrame(drawFrame) : 0;
    const isTurned = stage.turn();
    if (!up || !(lightUp() || isTurned || isChanged || fir.isWaiting)) return;
    isChanged = false;
    stage.draw();
    if (unprepared.length) stage.prepare(unprepared.shift());
    else if (fir.isWaiting) {
      fir.addNext();
      isChanged = true;
    }
    if (filmed || fir.isBusy || playback.isPaused) pace.measureAgain();
    else if (pace.drawn(now)) {
      fir.thinTo(pace.level.share);
      resize();
    }
  }
  function resize() {
    const width = filmed ? FILM.width : box.clientWidth;
    const height = filmed ? FILM.height : box.clientHeight;
    if (!width || !height || !up) return;
    const { pixels, depthWidth, depthHeight } = stage.setSize(width, height, filmed ? 1 : pace.level.ratio);
    up.bulbs.resize(pixels, depthWidth, depthHeight);
    isChanged = true;
  }
  new ResizeObserver(resize).observe(box);
  new IntersectionObserver(([entry]) => {
    isVisible = entry.isIntersecting;
    pace.measureAgain();
    if (isVisible && !asked) asked = requestAnimationFrame(drawFrame);
    tellSight();
  }).observe(box);

  // ----------------------------------------------------------- for the viewer
  let roomLight = {};
  function lightRoom(settings) {
    roomLight = settings;
    const { walls = 1, room: around = 1, fir: solid = 1 } = settings;
    room.lightWalls(walls);
    light.uniforms.uAmb.value = DARK * around;
    firMaterial.see(solid);
    isChanged = true;
  }
  function lookFrom(from, at) {
    stage.lookFrom({ from, at });
    isChanged = true;
  }
  function film(on) {
    if (on === !!filmed) return;
    const next = filmed ?? { ...FILM, light: {} };
    filmed = on ? { ...stage.whereFrom(), light: roomLight } : null;
    if (on) playback.cut();
    lightRoom(next.light);
    lookFrom(next.from, next.at);
    stage.mayTurn(!on);
    fir.thinTo(on ? 1 : pace.level.share);
    resize();
    pace.measureAgain();
  }

  return {
    play,
    /** Another tree: { strings: [{ points: [[x, y, z], ...] }, ...] }, and how it looks: any of
     * { kind, baubles, high, base }, see USUAL. What plays goes on: on the one before until the new one has grown. With
     * `atOnce`, for a slider, the new lights hang in the fir before until then. */
    setLayout,
    /** Resolves when the fir has grown. */
    ready: fir.ready,
    /** Seconds since the playing effect started. */
    seconds: playback.seconds,
    get paused() {
      return playback.isPaused;
    },
    pause: playback.pause,
    /** Lays pictures over what plays (playback.js): cover(bytes), uncover({ rest_s, fade_s }). */
    cover: playback.cover,
    uncover: playback.uncover,
    /** What effects that move to sound follow: hear(pieces), and whether anything may flash (playback.js). */
    hear: playback.hear,
    allowFlashing: playback.allowFlashing,
    /** Whether any of it is in the window, and tell() when that changes. */
    get isInSight() {
      return isVisible;
    },
    watchSight(tell) {
      tellSight = tell;
    },
    /** The colours that are seen, an [r, g, b] for each LED of every string: for tests, and from the console. */
    colours: () => shown,
    /** The overall brightness, 0..1. */
    dim: brightness.to,
    /** The bare tree, always from the same place and in the same size, until it is switched off. */
    film,
    /** How light the room is, nothing to do with the lights: { walls, room, fir }, 1 is as designed. */
    lightRoom,
    /** Looks from a place at a point, both [x, y, z] in metres. */
    lookFrom,
    canvas: stage.canvas,
  };
}
