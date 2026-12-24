/* A tree of made-up strings for the tests: the real supervisor and players, on
 * strings that live at 127.0.0.2 and up, Twinkly ones at 127.0.0.6 and 7. Nothing goes to the real ports or the
 * real network.
 */
import path from 'node:path';
import { FakeGovee, freePorts } from './fake-govee.js';
import { eventually } from './wait.js';
import { now } from '../../shared/node/clock.js';
import { withFound } from '../../shared/same-lights.js';

export const ports = await freePorts();
process.env.GOVEE_PORTS = ports.join();
process.env.GOVEE_EVERYBODY = '127.0.0.2,127.0.0.3,127.0.0.4,127.0.0.5';
process.env.TWINKLY_PORTS = (await freePorts()).join();
process.env.TWINKLY_EVERYBODY = '127.0.0.6,127.0.0.7';
/** Drivers for the tests. A server that is started hears of them by this name, the supervisor here by `folder`. */
const folder = (process.env.TREE_DRIVERS = path.join(import.meta.dirname, 'one-login'));
const { withTimeouts } = await import('../../player/drivers/lib/driver-timeouts.js');
const { OURS, findDrivers } = await import('../../player/drivers/index.js');
const { openSupervisor: keepOn } = await import('../../player/supervisor/supervisor.js');
const drivers = withTimeouts(await findDrivers(console.log, [OURS, folder]));

/** Less patient than on a real tree. With the usual pace a string is back within 15 s, with this one within 5;
 * a busy computer may need more. */
export const QUICK = { check: 0.3, retry: 0.1, longest: 1, answer: 0.2, hung: 3 };
export const RETURN_MS = 15000;

export const made = (n, address = `127.0.0.${n + 1}`) =>
  new FakeGovee({ id: 'XX:XX:XX:XX:XX:XX:00:0' + n, address, ports });
/** True while a string gets about its 30 frames a second. */
export const flowing = lamp => {
  const f = lamp.frames.at(-10);
  return !!f && performance.now() - f.at < 600;
};
/** What it shows: the last picture, its own colour, or all dark if it is switched off. */
export function picture(lamp) {
  if (lamp.shows === 'ours') return lamp.frames.at(-1)?.rgb;
  const { r, g, b } = lamp.shows === 'own' ? lamp.colour : { r: 0, g: 0, b: 0 };
  return Uint8Array.from({ length: 600 }, (_, i) => [r, g, b][i % 3]);
}
/** Whether nobody sees any light of it. Lights that are off are switched off at the string. */
export const isDark = lamp => lamp.shows === 'nothing' || (lamp.shows === 'ours' && lamp.light === 0);
export const forget = lamps => {
  for (const l of lamps) l.frames.length = 0;
};
/** Blends for three seconds, longer than usual, so that a busy computer still catches the middle of it. */
export const show = (tree, id, params = {}, start = now()) => tree.setShow({ id, params, start, fade_s: 3 });

/** A show from its beginning, or `ago_s` seconds into it. */
export const from = (id, params = {}, ago_s = 0) => ({ id, params, start: now() - ago_s });
/** The supervisor of these strings, for one test: when it ends, so does the supervisor. */
export async function keep(t, strings, options) {
  const tree = keepOn(strings, { drivers, folder, pace: QUICK, ...options });
  t.after(() => tree.close());
  return tree;
}
/**
 * Two strings for one test alone, both playing: { tree, lamps, known }.
 * `known()` are their entries, with what the supervisor has found out about them.
 */
export async function twoStrings(t, playing = from('rings')) {
  const lamps = [made(1), made(2)];
  const [one, two] = lamps;
  let entries = [
    { name: 'low', driver: 'govee', address: one.address, id: one.id.toLowerCase(), leds: 200 },
    { driver: 'govee', address: two.address, leds: 200 },
  ];
  const found = what => {
    entries = withFound(entries, what);
  };
  await Promise.all(lamps.map(lamp => lamp.power()));
  t.after(() => Promise.all(lamps.map(lamp => lamp.power(false))));
  const tree = await keep(t, entries, { show: playing, found });
  await eventually('both play', () => lamps.every(flowing));
  await eventually('both are known by their ids', () => entries.every(string => string.id));
  return { tree, lamps, known: () => entries };
}
