/* Choosing what is on, and how bright. */
import { find, isMeasuring } from '../../shows/catalogue.js';
import { need } from '../../lib/http.js';
import { playForAMoment, playOn, switchAll } from '../../playback/play-on-trees.js';
import { applyGivenNow } from '../../../shared/given.js';
import { log } from '../../../shared/node/log.js';

const MOST_NUMBERS = 2000;
/** For the measuring patterns, whose settings have no range: numbers and lists of numbers, nothing deeper. */
const isPlain = params => Object.values(params).every(value => {
  if (Array.isArray(value)) return value.length <= MOST_NUMBERS && value.every(Number.isFinite);
  return typeof value === 'boolean' || Number.isFinite(value);
});

/** For what has to be done also if something before it is an error: with a full disk, too, the lights can be switched off.
 * `begin(act)` begins with it at once, before anything is waited for: then the home may be another one
 * (trees/reloadable-home.js). `done()` waits for all of them, and only then the first error is told. */
function openAllOfThem() {
  const all = [];
  return {
    begin: act => all.push((async () => act())()),
    async done() {
      const failed = (await Promise.allSettled(all)).find(({ status }) => status === 'rejected');
      if (failed) throw failed.reason;
    },
  };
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
    const { begin, done } = openAllOfThem();
    applyGivenNow(body, {
      brightness: percent => targets.forEach(target => begin(() => target.setBrightness(percent))),
      flashing: mayFlash => begin(() => home.allowFlashing(mayFlash)),
      fps: rate => begin(() => home.setFps(rate)),
      on: isOn => begin(() => switchAll(targets, isOn)),
    });
    await done();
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
