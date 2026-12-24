/* What the page says about a string, made into an entry of strings.json: only
 * what its driver knows, and only what can be. */
import { placeOf } from '../player/drivers/index.js';
import { hide } from '../shared/node/log.js';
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

/** Resolves to the entry, or to an error that may have a `key`. `drivers`: all there are. */
export async function entryOf(given, drivers) {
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
  const light = await driver.open(entry);
  light.close();
  return entry;
}

export const isAt = (a, b) => placeOf(a) === placeOf(b);
/** Whether two strings would write over each other, as far as their driver knows. */
export function isInTheWay(a, b, drivers) {
  const { occupies } = drivers.find(driver => driver.id === a.driver);
  return !!occupies && a.driver === b.driver && occupies(a).some(part => occupies(b).includes(part));
}
/** The strings of one tree as somebody says them, or Refused: number `string` cannot be used, because of `key`. */
export async function entriesOf(given, drivers) {
  if (!Array.isArray(given) || given.length > MOST_STRINGS) throw new Refused(400, 'strings');
  const entries = [];
  const refused = (i, key, reason) => new Refused(400, 'string', { string: i, key, reason });
  for (const [i, one] of given.entries()) {
    const entry = await entryOf(one, drivers).catch(e => {
      throw refused(i, e.key ?? null, e.message);
    });
    const isTwice = !!entry.address && entries.some(other => isAt(entry, other));
    if (isTwice) throw refused(i, 'twice', 'it is in the list twice');
    const isOverlapping = entries.some(other => isInTheWay(entry, other, drivers));
    if (isOverlapping) throw refused(i, 'overlaps', 'another string has a part of it');
    entries.push(entry);
  }
  return entries;
}
export const areTooMany = leds => leds.reduce((sum, count) => sum + count, 0) > MOST_LEDS_TOGETHER;

const isText = value => typeof value === 'string';
/** A driver's steps for its lights: { language: [texts] }. Without a language they are taken for English. */
function stepsOf({ help = {} }) {
  const byLanguage = isText(help) || Array.isArray(help) ? { en: help } : help ?? {};
  const texts = Object.entries(byLanguage).map(([language, steps]) => [language, [steps].flat().filter(isText)]);
  return Object.fromEntries(texts.filter(([, steps]) => steps.length));
}
/** Resolves to what the page has to know of a driver, or to null if its lights are not for this computer. */
async function aboutDriver(driver) {
  let help = {}, isAvailable = true;
  try {
    help = stepsOf(driver);
    isAvailable = await driver.available?.() ?? true;
  } catch (e) { /* whatever somebody's own driver has there must not keep the others from being set up */ }
  if (!isAvailable) return null;
  const { id, name, settings, silent = false, expert = false } = driver;
  return { id, name, settings, silent, expert, help, ...(isAvailable !== true && { missing: isAvailable }) };
}
/** The same of all of them, those first that need no knowledge of their protocol. */
export async function aboutDrivers(drivers) {
  const all = (await Promise.all(drivers.map(aboutDriver))).filter(Boolean);
  return all.sort((a, b) => a.expert - b.expert);
}
