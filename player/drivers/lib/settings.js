/* What a driver can be told, for drivers that keep it in a table: the checking
 * of an entry, and the settings that several of them share. How the table is
 * built is in docs/contracts/driver.md.
 */
import net from 'node:net';

/** What is wrong with an entry: `key` is the setting. */
export const wrong = (key, message) => Object.assign(new Error(message), { key });

/** Somebody left it open, or the field in the form is empty. */
const isEmpty = value => (value ?? '') === '';
function check({ key, from, to, choices }, value) {
  if (key === 'address' && !net.isIPv4(value)) throw wrong(key, 'the address must be an IP address');
  if (choices && !choices.includes(value)) throw wrong(key, `${key} must be one of ${choices.join(', ')}`);
  const isNumber = Number.isFinite(from);
  const isInside = Number.isInteger(value) && value >= from && value <= to;
  if (isNumber && !isInside) throw wrong(key, `${key} must be a whole number, ${from} to ${to}`);
}
/** The values for these settings from an entry of strings.json: what is not said is the preset. */
export function valuesOf(settings, entry) {
  const values = {};
  for (const setting of settings) {
    const { key, required, preset } = setting, value = isEmpty(entry[key]) ? preset : entry[key];
    if (isEmpty(value) && required) throw wrong(key, `${key} is missing`);
    if (!isEmpty(value)) check(setting, value);
    values[key] = value;
  }
  return values;
}

// ---------------------------------------------------- settings that several have
export const ADDRESS = { key: 'address', label: { en: 'IP address', de: 'IP-Adresse', hu: 'IP-cím' }, required: true };
export const LEDS = {
  key: 'leds', label: { en: 'Number of LEDs', de: 'Anzahl der LEDs', hu: 'Égők száma' }, required: true, from: 1, to: 2000,
};
export const ORDER = {
  key: 'order',
  label: { en: 'Order of the colours', de: 'Reihenfolge der Farben', hu: 'A színek sorrendje' },
  note: {
    en: 'Change it if red shows as green or blue on the tree.',
    de: 'Ändere sie, wenn Rot am Baum grün oder blau aussieht.',
    hu: 'Akkor módosítsd, ha a piros zöldnek vagy kéknek látszik a fán.',
  },
  choices: ['RGB', 'RBG', 'GRB', 'GBR', 'BRG', 'BGR'],
  preset: 'RGB',
  rare: true,
};
