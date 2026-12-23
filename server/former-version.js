/* The files of the program before version 1.0, which lay in its own folder. Each
 * is taken over once, if there is nothing newer; the originals stay. */
import fs from 'node:fs';
import path from 'node:path';
import { log } from '../common/log.js';

/** It knew one kind of lights only. */
const LIGHTS = { name: '', driver: 'govee', leds: 200 };
const stringsOf = text => JSON.parse(text).lamps.map(({ ip, id }) => ({ ...LIGHTS, address: ip, id }));
function groupsOf(text) {
  const { favourites = [], rotate = false } = JSON.parse(text);
  return { groups: [{ id: 'favourites', shows: favourites }], rotate };
}
function profilesOf(text) {
  const presets = Object.entries(JSON.parse(text));
  return presets.map(([effect, params]) => ({ id: 'p-' + effect, name: effect, effect, params }));
}
/** One list of points for two strings of the same length, or null before the first scan: then there is
 * nothing to take. */
function layoutOf(text) {
  const measured = /export default (\{.*\});/s.exec(text)?.[1];
  if (!measured) return undefined;
  const { points } = JSON.parse(measured), half = points.length / 2;
  return { strings: [{ points: points.slice(0, half) }, { points: points.slice(half) }] };
}
/** What it kept where, and what becomes of it. */
const FILES = [
  { name: 'strings', file: 'lamps.json', convert: stringsOf },
  { name: 'favourites', file: 'favourites.json', convert: groupsOf },
  { name: 'profiles', file: 'presets.json', convert: profilesOf },
  { name: 'layout', file: 'web/ledmap.js', convert: layoutOf },
];

/** `store` is the data folder, `from` the folder of the program. */
export function takeOver(store, from) {
  for (const { name, file, convert } of FILES) {
    const old = path.join(from, file);
    if (store.has(name) || !fs.existsSync(old)) continue;
    try {
      const value = convert(fs.readFileSync(old, 'utf8'));
      if (value === undefined) continue;
      store.write(name, value);
      log(`took over ${file}`);
    } catch (e) {
      log(`could not take over ${file}: ${e.message}`);
    }
  }
}
