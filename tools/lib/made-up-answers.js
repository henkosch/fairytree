/* What the server would answer, made up for the pictures of the documents: two
 * strings that are found, and a tree that was filmed. Nothing here looks for
 * real lights.
 */
import livingRoom from '../../shared/trees/living_room.js';

/** Two strings on a network that belongs to nobody (192.0.2.x is kept for documents). */
export const SETUP = {
  revision: 'made-up',
  strings: [],
  wound: null,
  measured: false,
  unmeasured: [],
  drivers: [{ id: 'govee', name: 'Govee (LAN)', settings: [{ key: 'address', label: 'IP address', required: true }] }],
};
export const FOUND = {
  port_taken: false,
  found: [21, 22].map(n => ({
    driver: 'govee',
    id: 'made-up-' + n,
    name: 'Govee H80C4',
    address: '192.0.2.' + n,
    leds: 200,
  })),
};
/** Our own tree, as if three videos had shown most of it: from how many sides each LED was seen. */
export const SEEN = livingRoom.strings
  .flatMap(s => s.points)
  .map((_, i) => {
    if (i % 37 === 5) return 0;
    return i % 11 === 3 || i % 53 === 20 ? 1 : 2;
  });
const seenFrom = sides => SEEN.filter(count => count === sides).length;
export const SCAN = {
  ffmpeg: true,
  system: 'linux',
  leds: livingRoom.strings.map(s => s.points.length),
  wound: null,
  cycle_s: 5.5,
  pattern: true,
  before: false,
  solving: null,
  unsolved: null,
  videos: [361, 372, 355].map((read, i) => ({
    id: 'v' + i,
    name: `video-${i + 1}.mov`,
    size: 1,
    have: 1,
    state: 'ready',
    progress: 0,
    read,
    problem: null,
  })),
  map: {
    id: 'made-up',
    old: false,
    used: false,
    poor: false,
    mirror: null,
    well: seenFrom(2),
    once: seenFrom(1),
    guessed: seenFrom(0),
    turns: 9,
    clockwise: true,
  },
  next: 'enough',
};
/** What the state says of a tree that has lights. */
export const HAS_LIGHTS = {
  set_up: true,
  strings: livingRoom.strings.map(({ points }) => ({ name: '', driver: 'govee', leds: points.length, ok: true })),
};
