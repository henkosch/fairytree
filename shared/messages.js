/* The pictures on the real tree, and what the microphones hear, on their way to a page: how
 * they are written on the server (server/lib/message-stream.js) and read in the page
 * (frontend/data/page-stream.js).
 *
 * A message, little-endian:
 *    0  uint32   what it is, one of KINDS
 *    4  uint32   how many bytes come after the first 16
 *    8  float64  when it was made, in seconds on the server's clock
 *   16           a picture: r, g, b of every LED, string after string
 *                the sound: JSON, a list of { id, name, ours, address, bands }, one for each device
 *                what is heard: JSON, the last pieces of it (effects/engine/hearing/sound.js); none: nobody listens
 *                a light show: JSON, which one plays, and who plays its music (server/light-shows/light-shows.js)
 *                the end:   float32 rest_s, fade_s: so long the last one stands still, and then fades
 */
export const KINDS = {
  alive: 0, // nothing new, but the way is open
  picture: 1,
  end: 2, // the show comes back
  sound: 3, // of all microphone devices, for the meters
  heard: 4, // what the effect on the tree moves to
  lightShow: 5, // which light show plays, and from when on
};
const HEAD = 16;
/** No tree has so many LEDs. */
const MOST_BYTES = 1e6;

export function messageOf({ kind, made_s, bytes, rest_s = 0, fade_s = 0 }) {
  const more = kind === KINDS.end ? new Uint8Array(Float32Array.of(rest_s, fade_s).buffer) : (bytes ?? new Uint8Array(0));
  const message = new Uint8Array(HEAD + more.length);
  const head = new DataView(message.buffer);
  head.setUint32(0, kind, true);
  head.setUint32(4, more.length, true);
  head.setFloat64(8, made_s, true);
  message.set(more, HEAD);
  return message;
}
function read(kind, made_s, more) {
  if (kind !== KINDS.end) return { kind, made_s, bytes: more };
  const times = new DataView(more.buffer, more.byteOffset);
  return { kind, made_s, rest_s: times.getFloat32(0, true), fade_s: times.getFloat32(4, true) };
}

/** Cuts what comes into messages, wherever the network has cut it. Returns take(piece), which returns those that are
 * whole now. An error if these are no messages. */
export function openMessages() {
  let rest = new Uint8Array(0);
  return piece => {
    const bytes = new Uint8Array(rest.length + piece.length);
    bytes.set(rest);
    bytes.set(piece, rest.length);
    const view = new DataView(bytes.buffer);
    const messages = [];
    let at = 0;
    while (bytes.length - at >= HEAD) {
      const kind = view.getUint32(at, true);
      const size = view.getUint32(at + 4, true);
      if (!Object.values(KINDS).includes(kind) || size > MOST_BYTES) throw new Error('these are no messages');
      const end = at + HEAD + size;
      if (end > bytes.length) break;
      messages.push(read(kind, view.getFloat64(at + 8, true), bytes.subarray(at + HEAD, end)));
      at = end;
    }
    rest = bytes.slice(at);
    return messages;
  };
}
