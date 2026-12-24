/* The inner end of the bridge between world.js and the code: texts come in, and
 * a text goes out. Its first letter says what it is: F the bytes of pictures, a
 * letter for each; T something told; P a problem. */
import { openEffectHost } from 'effect-host';

// Taken before the code comes, which may put something else in their place.
const { parse } = JSON;
const { fromCharCode } = String;
const PIECE = 8192;                      // letters at once: a function takes only so many arguments

let host = null;
let isFile = null;

export function open(question) {
  const { layout, files } = parse(question);
  host = openEffectHost(layout);
  isFile = Object.fromEntries(files.map(name => [name, true]));
}
export function take(module) {
  try {
    return 'T' + host.take(module);
  } catch (e) { return mistake(e); }
}
export function frames(question) {
  try {
    const bytes = host.frames(parse(question));
    let letters = 'F';
    for (let at = 0; at < bytes.length; at += PIECE) letters += fromCharCode(...bytes.subarray(at, at + PIECE));
    return letters;
  } catch (e) { return mistake(e); }
}
export function mistake(e) {
  try {
    return 'P' + host.mistake(e, placeOf(e));
  } catch (another) { return 'P{}'; }
}
/** The first place in the files of the code on the way to the mistake (placesOf in strip-globals.js). */
function placeOf(e) {
  for (const place of String(e?.stack).split('\n')) {
    const [file, line, column] = place.split(':');
    if (isFile[file] === true) return { file, line: Number(line), column: Number(column) };
  }
  return {};
}
