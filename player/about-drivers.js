/* What the drivers say about themselves, and about the settings of a string that somebody is
 * just setting up. The server knows no driver, and one that somebody wrote may say anything
 * or fail: only plain data gets out, and one bad driver never keeps the others from being used.
 */
import { log } from '../shared/node/log.js';

const isText = value => typeof value === 'string';
const messageOf = e => String(e?.message ?? e);

/** A driver's steps for its lights: { language: [texts] }. Without a language they are taken for English. */
function stepsOf({ help = {} }) {
  const byLanguage = isText(help) || Array.isArray(help) ? { en: help } : help ?? {};
  const texts = Object.entries(byLanguage).map(([language, steps]) => [language, [steps].flat().filter(isText)]);
  return Object.fromEntries(texts.filter(([, steps]) => steps.length));
}
/** The same, but no steps rather than a mistake. */
function helpOf(driver) {
  try {
    return stepsOf(driver);
  } catch {
    return {};
  }
}
/** What has to be known of each to set up its lights. One that cannot be written down is left out. */
export function aboutDrivers(drivers) {
  return drivers.flatMap(driver => {
    const { id, name, settings = [], silent = false, expert = false } = driver;
    try {
      return [JSON.parse(JSON.stringify({ id, name, settings, silent, expert, help: helpOf(driver) }))];
    } catch (e) {
      log(`the settings of driver ${id} make no sense:`, messageOf(e));
      return [];
    }
  });
}
/** Whether this computer can have such lights: { driver: true, false, or what is missing, a text for each language }. */
export async function whichAreAvailable(drivers) {
  const answers = drivers.map(async driver => {
    try {
      return [driver.id, JSON.parse(JSON.stringify(await driver.available?.() ?? true))];
    } catch {
      return [driver.id, true];
    }
  });
  return Object.fromEntries(await Promise.all(answers));
}

/** The parts of a controller that a string uses up: two strings with the same one are in each other's way. */
function partsOf(driver, string) {
  try {
    return (driver.occupies?.(string) ?? []).map(String);
  } catch {
    return [];
  }
}
/** Whether a driver can do anything with a string: { problem, parts }. `problem` is null, or { key, message }: what is wrong,
 * and with which setting if the driver knows that. */
export async function checkString(drivers, string) {
  const driver = drivers.find(one => one.id === string.driver);
  if (!driver) return { problem: { key: 'driver', message: 'unknown kind of lights' }, parts: [] };
  try {
    const light = await driver.open(string);
    light.close();
  } catch (e) {
    return { problem: { key: isText(e?.key) ? e.key : null, message: messageOf(e) }, parts: [] };
  }
  return { problem: null, parts: partsOf(driver, string) };
}
