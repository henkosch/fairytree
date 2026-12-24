/* The file with everything somebody has set up (docs/contracts/settings-file.md),
 * as far as both the page and the server have to know it: how large it may be, what
 * it is called, and how it is written so that a person can read it. */

/** In bytes. The largest home there can be, ten trees with all their LEDs measured, needs about half of it. */
export const LARGEST_FILE = 10e6;

const twoDigits = number => String(number).padStart(2, '0');
/** magic-fairy-tree-2026-12-23.json, by the calendar of whoever saves it. */
export function fileNameOf(date) {
  const day = [date.getFullYear(), twoDigits(date.getMonth() + 1), twoDigits(date.getDate())].join('-');
  return `magic-fairy-tree-${day}.json`;
}
/** The text of the file: indented, but a point, a colour or a list of days stays on one line. A line break is never
 * part of a text in JSON, so no text of somebody's is touched. */
export const fileTextOf = settings =>
  JSON.stringify(settings, null, 2).replace(
    /\[\n[\s\d.,eE+-]*\n\s*\]/g,
    numbers => `[${numbers.slice(1, -1).trim().split(/,\s*/).join(', ')}]`,
  ) + '\n';
