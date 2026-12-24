/* A name that somebody typed, or that came in a file or in a link. */

export const LONGEST_NAME = 60;
const FILLERS = /[\u115f\u1160\u2800\u3164\uffa0]/g; // letters by the book, but blank
/** A name as people read it: no control characters, nothing invisible or that
 * turns the text around, no piles of accents. Empty if nothing is left. It is
 * still only text: a page must never take it for HTML. */
export function cleanName(v) {
  if (typeof v !== 'string') return '';
  const visible = v.slice(0, 10 * LONGEST_NAME).normalize('NFC').replace(FILLERS, '').replace(/[\p{C}\p{Zl}\p{Zp}]+/gu, ' ');
  const tidy = visible.replace(/(\p{M}{2})\p{M}+/gu, '$1').replace(/\s+/g, ' ').trim();
  return tidy.replace(/^[\p{M}\s]+$/u, '');
}
