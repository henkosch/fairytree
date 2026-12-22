/* A tree of made-up strings for the tests: the real supervisor and players, on
 * strings that live at 127.0.0.2 and up. Nothing goes to the real ports or the
 * real network.
 */
import path from 'node:path';
import { eventually, FakeGovee, freePorts } from './fake-govee.js';
import { now } from '../../common/clock.js';

export const ports = await freePorts();
process.env.GOVEE_PORTS = ports.join();
process.env.GOVEE_EVERYBODY = '127.0.0.2,127.0.0.3,127.0.0.4,127.0.0.5';
process.env.TREE_DRIVERS = path.join(import.meta.dirname, 'one-login');
export const { keep } = await import('../../server/keeper.js');
export { eventually };

/** Less patient than on a real tree. With the usual pace a string is back within 15 s, with this one within 5;
 * a busy computer may need more. */
export const QUICK = { check: 0.3, retry: 0.1, longest: 1, answer: 0.2, hung: 3 };
export const RETURN_MS = 15000;
export const pause = ms => new Promise(r => setTimeout(r, ms));

export const made = (n, address = `127.0.0.${n + 1}`) =>
  new FakeGovee({ id: 'XX:XX:XX:XX:XX:XX:00:0' + n, address, ports });
/** True while a string gets about its 30 frames a second. */
export const flowing = lamp => {
  const f = lamp.frames.at(-10);
  return !!f && performance.now() - f.at < 600;
};
export const picture = lamp => lamp.frames.at(-1)?.rgb;
export const forget = lamps => {
  for (const l of lamps) l.frames.length = 0;
};
/** Blends for three seconds, longer than usual, so that a busy computer still catches the middle of it. */
export const show = (tree, id, params = {}, start = now()) => tree.setShow({ id, params, start, fade_s: 3 });
