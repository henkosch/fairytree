/* Reads the file of an animation table: a line that names the columns,
 * `FRAME_ID,R_0,G_0,B_0,R_1,...`, then a line for every frame. Such files have
 * millions of numbers, so they are read digit by digit, without cutting the
 * text into pieces.
 */
const COMMA = 44, LINE_END = 10, SPACE = 32, ZERO = 48, NINE = 57;           // letters by their code
const LONGEST_HEADER = 1e6;

/** The frames of a table, `csv` as text or as bytes. `colours` is one row of bytes: frame after frame,
 * in it LED after LED, each with red, green and blue. */
export function readTable(csv) {
  const text = typeof csv === 'string' ? csv : new TextDecoder().decode(csv);
  const { leds, columns, names, end } = readHeader(text);
  const row = 3 * leds, room = Math.ceil((text.length - end) / (2 * row)) + 1;     // a number takes two letters or more
  const colours = new Uint8Array(room * row);
  let frames = 0, at = end + 1;
  for (let line = 2; at < text.length; line++) {
    const { count, next } = readLine(text, at, (cell, column) => {
      if (column >= columns.length) {
        const isBlank = !text.slice(cell.from, cell.to).trim();
        if (!isBlank) throw new Error(`line ${line} of the table has more than ${columns.length} columns`);
      } else if (columns[column] >= 0) {
        colours[frames * row + columns[column]] = numberIn(text, cell, line, names[column]);
      }
    });
    at = next;
    if (count === 0) continue;
    if (count < columns.length) {
      throw new Error(`line ${line} of the table has only ${count} of ${columns.length} columns`);
    }
    frames++;
  }
  if (!frames) throw new Error('the table has no frames');
  return { frames, leds, colours: colours.slice(0, frames * row) };
}

/** The first line: how many LEDs there are, the `names` of the columns, and for each of the `columns`
 * which byte of a frame it holds; -1 for the frame number and anything else. The line stops at `end`. */
function readHeader(text) {
  let from = text.charCodeAt(0) === 0xFEFF ? 1 : 0;          // the mark some programs put at the start of a file
  while (from < text.length && text.charCodeAt(from) <= SPACE) from++;
  const found = text.indexOf('\n', from), end = found < 0 ? text.length : found;
  if (end - from > LONGEST_HEADER) throw new Error('this is not an animation table: its first line has no end');

  const names = text.slice(from, end).split(',').map(name => name.trim().replace(/"/g, ''));
  const columns = names.map(name => {
    const [, colour, led] = /^([RGB])_(\d{1,5})$/i.exec(name) ?? [];
    return colour ? 3 * Number(led) + 'RGB'.indexOf(colour.toUpperCase()) : -1;
  });
  const used = columns.filter(byte => byte >= 0);
  if (!used.length) {
    const usual = 'FRAME_ID,R_0,G_0,B_0,R_1,...';
    throw new Error(`this is not an animation table: its first line must name the columns, ${usual}`);
  }
  const leds = 1 + Math.floor(used.reduce((most, byte) => Math.max(most, byte)) / 3);
  if (used.length !== 3 * leds || new Set(used).size !== used.length) {
    throw new Error(`the first line should name R, G and B of each of the ${leds} LEDs once`);
  }
  return { leds, columns, names, end };
}

/** Calls use({ from, to }, column) for each cell of the line that begins at `from`. Returns how many
 * there were, 0 for an empty line, and where the `next` line begins. */
function readLine(text, from, use) {
  let count = 0, start = from, isEmpty = true;
  for (let at = from; ; at++) {
    const letter = at < text.length ? text.charCodeAt(at) : LINE_END;
    if (letter !== COMMA && letter !== LINE_END) {
      if (letter > SPACE) isEmpty = false;
      continue;
    }
    if (letter === LINE_END && count === 0 && isEmpty) return { count, next: at + 1 };
    use({ from: start, to: at }, count);
    count++;
    start = at + 1;
    if (letter === LINE_END) return { count, next: at + 1 };
  }
}

/** The number in a cell, as a whole one from 0 to 255. */
function numberIn(text, cell, line, name) {
  let { from, to } = cell;
  while (from < to && text.charCodeAt(from) <= SPACE) from++;
  while (to > from && text.charCodeAt(to - 1) <= SPACE) to--;
  let value = 0, at = from;
  for (; at < to; at++) {
    const digit = text.charCodeAt(at);
    if (digit < ZERO || digit > NINE) break;
    value = 10 * value + digit - ZERO;
  }
  const isWhole = at === to && at > from;
  if (!isWhole) value = unusualNumber(text.slice(from, to), line, name);
  return Math.min(255, Math.max(0, Math.round(value)));
}
/** 210.0, -0.5, 1e2, or no number at all. */
function unusualNumber(cell, line, name) {
  const value = cell ? Number(cell) : NaN;
  if (!Number.isFinite(value)) {
    throw new Error(`line ${line} of the table, ${name}: "${cell.slice(0, 20)}" is not a number`);
  }
  return value;
}
