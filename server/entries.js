/* What the page says about a string, made into an entry of strings.json: only
 * what its driver knows, and only what can be. */
import { hide } from '../shared/node/log.js';
import { placeOf } from '../shared/same-lights.js';
import { isHomeAddress } from './home-addresses.js';
import { Refused } from './http.js';

const MOST_STRINGS = 50, MOST_LEDS_TOGETHER = 5000;
export const MOST_LEDS = 2000;
const LONGEST_NAME = 60, LONGEST_TEXT = 200;

/** Whether it can be an address at all, wherever that is: a broker may be anywhere. */
export const isAddress = value => typeof value === 'string' && /^[\w.:-]{1,100}$/.test(value);
/** Whether a setting may be that. The number of LEDs means something to us, the others only to the driver. */
function isPossible(key, value) {
  if (key === 'leds') return Number.isInteger(value) && value >= 1 && value <= MOST_LEDS;
  return Number.isFinite(value) || (typeof value === 'string' && value.length <= LONGEST_TEXT);
}
const isEmpty = value => value === undefined || value === null || value === '';

/** What is wrong with an entry: `key` is the setting; an error without one comes from the driver itself. */
const wrong = (key, message) => Object.assign(new Error(message), { key });

/** Checks entries for one request. `player` knows the kinds of lights, and whether one can use a string
 * (docs/architecture/player-api.md). */
export async function openEntryCheck(player) {
  const drivers = await player.listDrivers();
  const partsOf = new Map();             // entry -> the parts of a controller that it uses up

  /** Resolves to the entry, or to an error that may have a `key`. */
  async function entryOf(given) {
    const driver = drivers.find(one => one.id === given?.driver);
    if (!driver) throw wrong('driver', 'unknown kind of lights');
    const entry = { name: String(given.name ?? '').trim().slice(0, LONGEST_NAME), driver: driver.id };
    for (const { key, required, preset } of driver.settings) {
      const value = isEmpty(given[key]) ? preset : given[key];
      if (isEmpty(value)) {
        if (required) throw wrong(key, `${key} is missing`);
        continue;
      }
      if (key === 'address' && !isHomeAddress(value)) throw wrong(key, 'the address is not one of a home network');
      if (!isPossible(key, value)) throw wrong(key, `${key} cannot be that`);
      entry[key] = value;
    }
    if (given.raw === true) entry.raw = true;
    // Whatever the driver says about it now, or later.
    hide([entry.address, entry.id]);
    // The driver may know better.
    const { problem, parts } = await player.checkString(entry);
    if (problem) throw wrong(problem.key, problem.message);
    partsOf.set(entry, parts);
    return entry;
  }
  /** Whether two strings would write over each other, as far as their driver knows. Both have to be known here. */
  const isInTheWay = (a, b) => a.driver === b.driver && partsOf.get(a).some(part => partsOf.get(b).includes(part));

  return {
    entryOf, isInTheWay,
    /** Asks about entries that are in use already. */
    async know(entries) {
      for (const entry of entries) partsOf.set(entry, (await player.checkString(entry)).parts);
    },
    /** The strings of one tree as somebody says them, or Refused: number `string` cannot be used, because of `key`. */
    async entriesOf(given) {
      if (!Array.isArray(given) || given.length > MOST_STRINGS) throw new Refused(400, 'strings');
      const entries = [];
      const refused = (i, key, reason) => new Refused(400, 'string', { string: i, key, reason });
      for (const [i, one] of given.entries()) {
        const entry = await entryOf(one).catch(e => {
          throw refused(i, e.key ?? null, e.message);
        });
        const isTwice = !!entry.address && entries.some(other => placeOf(entry) === placeOf(other));
        if (isTwice) throw refused(i, 'twice', 'it is in the list twice');
        const isOverlapping = entries.some(other => isInTheWay(entry, other));
        if (isOverlapping) throw refused(i, 'overlaps', 'another string has a part of it');
        entries.push(entry);
      }
      return entries;
    },
  };
}
export const areTooMany = leds => leds.reduce((sum, count) => sum + count, 0) > MOST_LEDS_TOGETHER;

/** What the page has to know of the drivers whose lights this computer can have, those first that need no knowledge of
 * their protocol. `available`: which these are (availableDrivers in docs/architecture/player-api.md). */
export function driversForPage(drivers, available) {
  const all = drivers.filter(({ id }) => available[id]).map(driver => (
    available[driver.id] === true ? driver : { ...driver, missing: available[driver.id] }
  ));
  return all.sort((a, b) => a.expert - b.expert);
}
