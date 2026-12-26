/* What comes from the server by itself, topic by topic: what the messages of each say to the page.
 * Who asks for what, and when, is in connection.js; how they come, in event-channel.js. A new topic is
 * a line in TOPICS (shared/event-messages.js), one here, and one on the server (trees/home.js).
 */
import { KINDS, jsonIn } from '../../shared/event-messages.js';
import { openJitterBuffer } from '../../shared/jitter-buffer.js';

const seconds = () => performance.now() / 1000;

/** The colours of a picture, or how the last one goes. */
function pictureIn({ kind, bytes }) {
  if (kind !== KINDS.end) return { bytes };
  const times = new DataView(bytes.buffer, bytes.byteOffset);
  return { rest_s: times.getFloat32(0, true), fade_s: times.getFloat32(4, true) };
}

/** `subscribe` is that of the event channel. Each of these returns what ends it. */
export const eventTopics = subscribe => ({
  /** see({ bytes }) or see({ rest_s, fade_s }), evenly and in order. Without a connection the last picture stays: the
   * next one says how things are. */
  watchPictures(see) {
    const steady = openJitterBuffer({ show: see, clock: seconds });
    let number = 0;
    const end = subscribe('pictures', message => steady.take(number++, message.made_s, pictureIn(message)));
    return () => {
      end();
      steady.close();
    };
  },
  /** see({ pieces, made_s }) */
  watchHeard: see => subscribe('heard', ({ made_s, bytes }) => see({ pieces: jsonIn(bytes), made_s })),
  /** see(devices), or see(null) without a connection */
  watchSound: see => subscribe('sound', ({ bytes }) => see(jsonIn(bytes)), isOpen => see(isOpen ? [] : null)),
  /** see(message, made_s): the moment at which it was said, on the clock of the server. */
  watchLightShow: see => subscribe('light_show', ({ made_s, bytes }) => see(jsonIn(bytes), made_s)),
});
