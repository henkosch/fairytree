/* Choosing what is on, and how bright. */
import { find, isMeasuring } from '../catalogue.js';
import { need } from '../http.js';
import { playForAMoment, playOn, switchAll } from '../play-on.js';
import { log } from '../../shared/node/log.js';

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
  app.post('/moment', async ({ body: { id, params = {}, brightness, seconds }, tree, targets }) => {
    if (seconds === 0) {
      for (const target of targets) target.endMoments();
      return state(tree);
    }
    const show = id === undefined ? undefined : find(id);
    need(id === undefined || (show && !isMeasuring(id)), 400, 'unknown effect');
    await playForAMoment(home, targets, { show, changes: params, brightness, seconds });
    return state(tree);
  });
  app.post('/lights', async ({ body: { on, brightness, flashing, fps }, tree, targets }) => {
    if (brightness !== undefined) eachOf(targets, target => target.setBrightness(brightness));
    if (flashing !== undefined) await home.allowFlashing(flashing);
    if (fps !== undefined) home.setFps(fps);
    if (on !== undefined) switchAll(targets, on);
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
