/* What the pages that are open cannot know by themselves of what the lights show, as two topics of
 * the event channel (lib/event-channel.js): the pictures of another light program or of a light
 * show that cover what is on, each as it was handed to the player (trees/tree.js); and what a
 * microphone hears, for the effects that move to sound (tree-sound.js). Without a page nothing is
 * made of it.
 */
import { now } from '../../shared/node/clock.js';
import { KINDS, jsonBytes, messageOf } from '../../shared/event-messages.js';
import { openTopic } from '../lib/event-channel.js';

const LOST_END_S = 1.5;                  // so slowly pictures fade whose end nobody saw

export function openPictureTopic({ clock = now } = {}) {
  let last = null;                       // what covers the show now: { parts, made_s }

  const pictureOf = ({ parts, made_s }) => messageOf({
    kind: KINDS.picture, made_s, bytes: Buffer.concat(parts.map(({ rgb }) => Buffer.from(rgb, 'base64'))),
  });
  const endOf = ({ rest_s, fade_s }) => messageOf({
    kind: KINDS.end, made_s: clock(), bytes: new Uint8Array(Float32Array.of(rest_s, fade_s).buffer),
  });
  const topic = openTopic({
    // Without a picture the page is told so: it may still show the last one of before, from another connection or
    // another server, and the end of that got lost.
    newest: () => (last ? pictureOf(last) : endOf({ rest_s: 0, fade_s: LOST_END_S })),
  });
  return {
    ...topic,
    /** What the players of this tree get: `parts`, for each string { rgb }, or `end`, { rest_s, fade_s }. */
    hear({ parts, end }) {
      last = parts ? { parts, made_s: clock() } : null;
      if (topic.count()) topic.offer(parts ? pictureOf(last) : endOf(end));
    },
  };
}

const APART_S = 0.05;                    // the sound goes to the pages so often, and at once at a beat
/** Each message has this much of the sound, more than is new: whoever is slow does not get all of them. */
const TOLD_S = 0.2;

/** The pieces of the sound (effects/engine/hearing/sound.js). None at all: nobody listens any more. */
export function openHeardTopic({ clock = now } = {}) {
  let lately = [];
  let toldAt = -Infinity, beat = null;   // when the last message was made, and the number of the last beat in it

  const messageNow = () => messageOf({ kind: KINDS.heard, made_s: clock(), bytes: jsonBytes(lately) });
  const topic = openTopic({ newest: () => (lately.at(-1)?.at > clock() - TOLD_S ? messageNow() : null) });
  return {
    ...topic,
    /** The next pieces, as the player gets them; null: nobody listens any more. */
    hear(pieces) {
      const time = clock(), latest = pieces?.at(-1);
      lately = pieces ? [...lately, ...pieces].filter(({ at }) => at > latest.at - TOLD_S) : [];
      const isDue = !pieces || time - toldAt >= APART_S || (latest.beat?.number ?? null) !== beat;
      if (!isDue || !topic.count()) return;
      toldAt = time;
      beat = latest?.beat?.number ?? null;
      topic.offer(messageNow());
    },
  };
}
