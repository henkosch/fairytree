/* What covers the show on a real tree, for the pages that are open: pictures that go with
 * music, whoever has drawn them, and those of another light program. No page could draw them
 * itself, so it gets each as it was handed to the players (keeper.js), by way of
 * message-stream.js. Without a page nothing is made and nothing is kept but the newest
 * picture.
 */
import { now } from '../shared/node/clock.js';
import { KINDS, messageOf } from '../web/shared/messages.js';
import { openTopic } from './message-stream.js';

const LOST_END_S = 1.5;                  // so slowly pictures fade whose end nobody saw

export function openPictureTopic({ clock = now } = {}) {
  let last = null;                       // what covers the show now: { parts, made_s }

  const pictureOf = ({ parts, made_s }) => messageOf({
    kind: KINDS.picture, made_s, bytes: Buffer.concat(parts.map(({ rgb }) => Buffer.from(rgb, 'base64'))),
  });
  const endOf = how => messageOf({ kind: KINDS.end, made_s: clock(), ...how });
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
