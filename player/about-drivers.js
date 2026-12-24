/* What the drivers say about themselves, and about the settings of a string that somebody is
 * just setting up. The server knows no driver, and one that somebody wrote may fail anywhere:
 * that never keeps the others from being used.
 */
const isText = value => typeof value === 'string';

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
/** What has to be known of each to set up its lights. */
export const aboutDrivers = drivers => drivers.map(driver => {
  const { id, name, settings = [], silent = false, expert = false } = driver;
  return { id, name, settings, silent, expert, help: helpOf(driver) };
});
/** Whether this computer can have such lights: { driver: true, false, or what is missing, a text for each language }. */
export async function whichAreAvailable(drivers) {
  const answers = drivers.map(async driver => {
    try {
      return [driver.id, await driver.available?.() ?? true];
    } catch {
      return [driver.id, true];
    }
  });
  return Object.fromEntries(await Promise.all(answers));
}
/** What is wrong with the settings of a string, { key, message }, with the setting if the driver knows it; null if its
 * driver can use them. */
export async function checkString(drivers, string) {
  const driver = drivers.find(one => one.id === string.driver);
  if (!driver) return { key: 'driver', message: 'unknown kind of lights' };
  try {
    (await driver.open(string)).close();
    return null;
  } catch (e) {
    return { key: isText(e?.key) ? e.key : null, message: String(e?.message ?? e) };
  }
}
