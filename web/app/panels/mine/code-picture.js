/* Small pictures of the programs from the effect editor. Each runs for one
 * frame in its closed box (sandbox/), one after the other. What came from a
 * stranger and was never started here gets none, nor what took the page down
 * the last time: a list must not run it. */
import { drawFrame } from '../../tree3d/drawn.js';
import { endedBadly, starting, wentWell } from '../../own/works.js';
import { FPS, openBox } from '../../sandbox/box.js';

const AT_S = 5; // the moment on the picture, as in thumb()
const made = new Map(); // text -> its canvas, or null if it does not work
let line = Promise.resolve();

async function take({ key, text }, page) {
  const layout = await page.picture.layout();
  const leds = layout.strings.map(s => s.points.length);
  const box = openBox(text, layout, { leds });
  starting(key, { by: 'picture' });
  try {
    await box.ready;
    return drawFrame((await box.frames(AT_S * FPS, 1, {})).frames, leds);
  } catch (e) {
    return null;
  } finally {
    box.close();
    wentWell(key, { by: 'picture' });
  }
}
/** Resolves to a canvas, or to null. `wanted()` says whether there is still a place for it. */
export function codePicture(work, page, wanted) {
  return (line = line
    .catch(() => {})
    .then(async () => {
      if (!wanted() || !work.trusted || endedBadly(work.key)) return null;
      if (!made.has(work.text)) made.set(work.text, await take(work, page));
      const one = made.get(work.text);
      if (!one) return null;
      // The list may be drawn again: every row has a canvas of its own.
      const copy = Object.assign(document.createElement('canvas'), {
        width: one.width,
        height: one.height,
        className: 'thumb',
      });
      copy.getContext('2d').drawImage(one, 0, 0);
      return copy;
    }));
}
