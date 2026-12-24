/* A program as one word for an address, and back. It is squeezed, or a link
 * would soon be too long for most messengers. */
const LONGEST = 12000; // characters of a link; more do not arrive everywhere
/** Characters of a program: the server takes no larger file (server/shows/own-effect-files.js). */
export const LARGEST = 200000;

async function through(bytes, stream, most = Infinity) {
  const reader = new Blob([bytes]).stream().pipeThrough(stream).getReader();
  const parts = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    // A few characters can unpack to gigabytes.
    if (size > most) {
      reader.cancel().catch(() => {});
      throw new Error('too large');
    }
    parts.push(value);
  }
  return new Uint8Array(await new Blob(parts).arrayBuffer());
}
/** Null if it gets too long. */
export async function packCode(text) {
  const bytes = await through(new TextEncoder().encode(text), new CompressionStream('deflate-raw'));
  let letters = '';
  for (const b of bytes) letters += String.fromCharCode(b);
  const word = btoa(letters).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  return word.length > LONGEST ? null : word;
}
/** Null if it is damaged. */
export async function unpackCode(word) {
  if (word.length > LONGEST) return null;
  try {
    const bytes = await through(
      Uint8Array.from(atob(word.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)),
      new DecompressionStream('deflate-raw'),
      LARGEST,
    );
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch (e) {
    return null;
  }
}
