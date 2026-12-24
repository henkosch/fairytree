/* An effect whose pictures come out of the closed box, to be used like any
 * other: the view plays it, a card draws it, and its flashing is measured. The
 * box is opened when somebody wants a picture, and closed when nobody has for a
 * while. */
import { strings } from '../../effects/engine/draw.js';
import { onNewTree } from '../../effects/engine/lib/tree.js';
import { openBox } from './box.js';
import { streamOf } from './stream.js';

const FPS = 30;
const IDLE_MS = 5000;
/** A box that broke is not opened again before this. */
const BROKEN_MS = 10000;
/** Pictures with settings nobody has asked for so long are forgotten. */
const FADED_MS = 2000;

/** The tree in use as a layout: what the effects draw on now, not what will be. */
function layoutNow() {
  const stringOf = leds => ({ points: leds.map(({ x, y, z }) => [x, y, z]) });
  return { trunk: [0, 0], strings: strings().map(stringOf) };
}
const ledsNow = () => strings().map(string => string.length);

/** `read()` resolves to the text of the effect, and of the files beside it: { code, beside: [{ name, text }] }. */
export function sandboxedEffect({ id, mood, sound, defaults, read }) {
  let box = null; // a promise of the open box
  let idle = null; // the timer that closes it
  let brokenAt = -Infinity;
  const streams = new Map(); // settings as text -> { stream, usedAt }: while they change there are two

  function close() {
    clearTimeout(idle);
    box?.then(
      one => one.close(),
      () => {},
    );
    box = null;
    streams.clear();
  }
  onNewTree(close);

  async function open() {
    const { code, beside } = await read();
    const one = openBox(code, layoutNow(), { leds: ledsNow(), beside });
    try {
      await one.ready;
    } catch (e) {
      one.close();
      throw e;
    }
    return one;
  }
  /** As in box.js: `count` pictures from number `from` on, `how` they are drawn. */
  async function frames(from, count, params, how) {
    if (performance.now() - brokenAt < BROKEN_MS) throw new Error('it broke a moment ago');
    clearTimeout(idle);
    idle = setTimeout(close, IDLE_MS);
    const opened = (box ??= open());
    try {
      return await (await opened).frames(from, count, params, how);
    } catch (e) {
      const isOver = await opened.then(
        one => one.closed,
        () => true,
      );
      if (isOver && opened === box) {
        brokenAt = performance.now();
        close();
      }
      throw e;
    }
  }
  const run = {
    get leds() {
      return ledsNow();
    },
    frames,
    closed: false,
  };

  function streamWith(params) {
    const key = JSON.stringify(params);
    const now = performance.now();
    if (!streams.has(key)) {
      for (const [old, { usedAt }] of streams) if (now - usedAt > FADED_MS) streams.delete(old);
      streams.set(key, { stream: streamOf(run, params, () => {}) });
    }
    const one = streams.get(key);
    one.usedAt = now;
    return one.stream;
  }
  return {
    id,
    mood,
    sound,
    defaults,
    /** For whoever can wait for pictures: a run, as in player/drawing/effect-run.js. */
    run,
    /** Null as long as there is no picture yet. */
    colors(t, { string, ...params }) {
      return streamWith(params).effect.colors(t, { string });
    },
    /** One picture of the whole tree at a second, as bytes. */
    still: async (second, params) => (await frames(Math.round(second * FPS), 1, params)).frames,
  };
}
