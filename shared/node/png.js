/* Makes a PNG of a picture, without any package. A PNG is rows of bytes,
 * each after a 0, squeezed, in named and checked pieces. */
import { crc32, deflateSync } from 'node:zlib';

const SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const BITS = 8;
const RED_GREEN_BLUE = 2;

/** The bytes of the file. `colourAt(x, y)` is the [r, g, b] of a pixel, whole numbers from 0 to 255. A `comment`, in
 * plain ASCII, stands in the file as it is, and no program shows it in the picture. */
export function pngOf(width, height, colourAt, comment = '') {
  const rowLength = 1 + 3 * width;
  const rows = Buffer.alloc(rowLength * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) rows.set(colourAt(x, y), y * rowLength + 1 + 3 * x);
  }
  const head = Buffer.alloc(13);
  head.writeUInt32BE(width, 0);
  head.writeUInt32BE(height, 4);
  head.set([BITS, RED_GREEN_BLUE], 8);
  const said = comment ? [pieceOf('tEXt', Buffer.from(`Comment\0${comment}`, 'latin1'))] : [];
  const pieces = [pieceOf('IHDR', head), ...said, pieceOf('IDAT', deflateSync(rows)), pieceOf('IEND', Buffer.alloc(0))];
  return Buffer.concat([SIGNATURE, ...pieces]);
}
/** Its length, its name, what is in it, and a checksum of both. */
function pieceOf(name, data) {
  const piece = Buffer.alloc(data.length + 12);
  piece.writeUInt32BE(data.length, 0);
  piece.write(name, 4, 'latin1');
  data.copy(piece, 8);
  piece.writeUInt32BE(crc32(piece.subarray(4, data.length + 8)), data.length + 8);
  return piece;
}
