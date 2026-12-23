/* LED maps in the formats of other tree projects, to and from our layouts:
 *
 * - GIFT coordinates, made for Matt Parker's trees: a line `x,y,z` for each
 *   LED. x and y go from -1 to 1 with the trunk in the middle, z goes up from 0
 *   in the same unit.
 * - Pixelblaze maps: a JSON list of [x, y, z].
 *
 * The axes are ours: x and y lie on the floor, z points up. Neither format
 * knows strings, so the reader may be told how many LEDs each has.
 */
const rounded = v => +v.toFixed(6);

/** All LEDs of a layout, in the size and place GIFT asks for. */
function normal(layout) {
  const points = layout.strings.flatMap(string => string.points);
  const [xs, ys, zs] = [0, 1, 2].map(axis => {
    const values = points.map(point => point[axis]), least = Math.min(...values), most = Math.max(...values);
    return { least, size: most - least, middle: (least + most) / 2 };
  });
  const unit = Math.max(xs.size, ys.size) / 2 || 1;
  return points.map(([x, y, z]) =>
    [(x - xs.middle) / unit, (y - ys.middle) / unit, (z - zs.least) / unit].map(rounded));
}
/** No line end after the last LED: some viewers would take it for one more. */
export const toGift = layout => normal(layout).map(point => point.join(',')).join('\n');
export const toPixelblaze = layout => JSON.stringify(normal(layout));

/** Splits the LEDs into strings of the given lengths; without them it is one string. */
function toLayout(points, lengths = [points.length]) {
  if (!points.length) throw new Error('there are no LEDs in this file');
  if (!lengths.length || !lengths.every(length => Number.isInteger(length) && length > 0)) {
    throw new Error('the length of every string must be a whole number above 0');
  }
  const total = lengths.reduce((sum, length) => sum + length, 0);
  if (total !== points.length) {
    throw new Error(`the strings have ${total} LEDs together, but the file has ${points.length}`);
  }
  let at = 0;
  return { strings: lengths.map(length => ({ points: points.slice(at, at += length) })) };
}

/** Reads GIFT coordinates. Spaces, tabs or semicolons may part the numbers,
 * brackets may stand around them (Matt Parker's first tree had them), and
 * empty lines and lines starting with # or // do not count. A first line may
 * name the columns. */
export function fromGift(text, lengths) {
  const lines = plain(text).split(/\r\n|\r|\n/), points = [];
  let columns = null;
  lines.forEach((raw, i) => {
    let line = raw.trim();
    if (/^[[(]/.test(line)) line = line.slice(1).replace(/[\])],?$/, '').trim();
    if (!line || /^(#|\/\/)/.test(line)) return;
    if (line.includes(';')) line = line.replace(/,/g, '.');                 // 0,5;1,2;3 from a table in some languages
    const cells = line.split(/\s*[,;\t]\s*|\s+/).filter((c, k, all) => c || k < all.length - 1);
    if (!columns && !points.length && !cells.some(isNumber)) {
      columns = ['x', 'y', 'z'].map(name => cells.findIndex(c => c.replace(/"/g, '').toLowerCase() === name));
      if (!columns.includes(-1)) return;
    }
    const three = columns && !columns.includes(-1) ? columns.map(k => cells[k]) : cells;
    if (three.length !== 3 || !three.every(isNumber)) {
      throw new Error(`line ${i + 1} is not the place of an LED, three numbers x,y,z: ${shorten(raw)}`);
    }
    points.push(three.map(Number));
  });
  return toLayout(points, lengths);
}
const isNumber = c => c !== undefined && c !== '' && Number.isFinite(Number(c));
const shorten = s => (s.length > 40 ? s.slice(0, 40) + '...' : s);
/** Without the invisible mark some programs put at the start of a file. */
const plain = text => String(text).replace(/^\uFEFF/, '');

/** Reads a Pixelblaze map. Only a list: a map that is a program is not run. */
export function fromPixelblaze(text, lengths) {
  const source = plain(text).trim();
  if (/^(function|\(|\w+\s*=>)/.test(source)) {
    throw new Error('this Pixelblaze map is a program; only a list of places can be read');
  }
  let list;
  try {
    // Comments and a comma after the last one are usual there, but no JSON.
    list = JSON.parse(source.replace(/^[ \t]*\/\/.*$/gm, '').replace(/,(\s*\])/g, '$1'));
  } catch {
    list = null;
  }
  if (!Array.isArray(list)) throw new Error('this is not a Pixelblaze map: a JSON list of [x, y, z] is needed');
  list.forEach((point, i) => {
    if (Array.isArray(point) && point.length === 3 && point.every(Number.isFinite)) return;
    const found = shorten(JSON.stringify(point) ?? '');
    throw new Error(`entry ${i + 1} is not the place of an LED, three numbers [x, y, z]: ${found}`);
  });
  return toLayout(list, lengths);
}

/** Reads either kind. */
export function readMap(text, lengths) {
  const isList = /^\s*\[\s*(\[|\/\/)/.test(plain(text));
  return isList ? fromPixelblaze(text, lengths) : fromGift(text, lengths);
}
