/* Choosing what is on, and how bright. */
import { find, isMeasuring } from '../../shows/catalogue.js';
import { need } from '../../lib/http.js';
import { playForAMoment, playOn, switchAll } from '../../playback/play-on-trees.js';
import { applyGiven } from '../../../shared/given.js';
import { log } from '../../../shared/node/log.js';

const MOST_NUMBERS = 2000;
/** For the measuring patterns, whose settings have no range: numbers and lists of numbers, nothing deeper. */
const isPlain = params => Object.values(params).every(value => {
  if (Array.isArray(value)) return value.length <= MOST_NUMBERS && value.every(Number.isFinite);
  return typeof value === 'boolean' || Number.isFinite(value);
});

/** Does it for all of them, also if one is an error; that is told afterwards. */
function eachOf(targets, act) {
  const errors = [];
  for (const target of targets) {
    try {
      act(target);
    } catch (e) {
      errors.push(e);
    }
  }
  if (errors.length) throw errors[0];
}

export async function playing(app, { home, state }) {
  app.post('/show', async ({ body: { id, params = {}, go_on: goOn }, tree, targets }) => {
    const show = id === null ? null : find(id);
    need(show || id === null, 400, 'unknown effect');
    need(!isMeasuring(id) || isPlain(params), 400, 'params');
    await playOn(home, targets, show, params, { goOn });
    return state(tree);
  });
  /** An effect, a brightness or both for so many seconds, and then back; 0: back now. */
  app.post('/moment', async ({ body, tree, targets }) => {
    const { id, params = {}, brightness, seconds } = body, isOnlyBrightness = !('id' in body);
    if (seconds === 0) {
      for (const target of targets) target.endMoments();
      return state(tree);
    }
    const show = find(id), isAnyEffect = !!show && !isMeasuring(id);
    need(isAnyEffect || isOnlyBrightness, 400, 'unknown effect');
    await playForAMoment(home, targets, { show, changes: params, brightness, seconds });
    return state(tree);
  });
  app.post('/lights', async ({ body, tree, targets }) => {
    await applyGiven(body, {
      brightness: percent => eachOf(targets, target => target.setBrightness(percent)),
      flashing: mayFlash => home.allowFlashing(mayFlash),
      fps: rate => home.setFps(rate),
      on: isOn => switchAll(targets, isOn),
    });
    return state(tree);
  });
  app.post('/rotate', async ({ body: { on, group }, tree }) => {
    need(home.own.book.group(group), 400, 'unknown group');
    tree.rotate(on, group);
    log('rotation', on ? 'on' : 'off');
    return state(tree);
  });
  app.post('/next', async ({ tree }) => {
    tree.next();
    return state(tree);
  });
}
