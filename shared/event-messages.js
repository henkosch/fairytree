/* The messages of the event channel, on their way from the server (server/lib/event-channel.js) to a
 * page (frontend/data/event-channel.js), and which topic each belongs to.
 *
 * A message, little-endian:
 *    0  uint32   what it is, one of KINDS
 *    4  uint32   how many bytes come after the first 16
 *    8  float64  when it was made, in seconds on the server's clock
 *   16           what it says. The channel never looks into that, only whoever writes and reads the topic:
 *                a picture: r, g, b of every LED, string after string
 *                the end:   float32 rest_s, fade_s: so long the last one stands still, and then fades
 *                the sound: JSON, a list of { id, name, ours, address, bands }, one for each device
 *                what is heard: JSON, the last pieces of it (effects/engine/hearing/sound.js); none: nobody listens
 *                a light show: JSON, which one plays, and who plays its music (server/light-shows/light-shows.js)
 */
export const KINDS = {
  alive: 0, // nothing new, but the way is open: this one belongs to the channel itself
  picture: 1,
  end: 2, // the show comes back
  sound: 3, // of all microphone devices, for the meters
  heard: 4, // what the effect on the tree moves to
  lightShow: 5, // which light show plays, and from when on
};
/** The topics, by the names a page asks for, and the kinds of their messages. */
export const TOPICS = {
  pictures: [KINDS.picture, KINDS.end],
  heard: [KINDS.heard],
  sound: [KINDS.sound],
  light_show: [KINDS.lightShow],
};
const HEAD = 16;
/** No tree has so many LEDs. */
const MOST_BYTES = 1e6;

export function messageOf({ kind, made_s, bytes = new Uint8Array(0) }) {
  const message = new Uint8Array(HEAD + bytes.length);
  const head = new DataView(message.buffer);
  head.setUint32(0, kind, true);
  head.setUint32(4, bytes.length, true);
  head.setFloat64(8, made_s, true);
  message.set(bytes, HEAD);
  return message;
}
/** Most of them say something in JSON. */
export const jsonBytes = value => new TextEncoder().encode(JSON.stringify(value));
export const jsonIn = bytes => JSON.parse(new TextDecoder().decode(bytes));

/** Cuts what comes into messages, wherever the network has cut it. Returns take(piece), which returns those that are
 * whole now: { kind, made_s, bytes }. An error if these are no messages. */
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
      messages.push({ kind, made_s: view.getFloat64(at + 8, true), bytes: bytes.subarray(at + HEAD, end) });
      at = end;
    }
    rest = bytes.slice(at);
    return messages;
  };
}
