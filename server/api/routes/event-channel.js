/* The way of the event channel (server/lib/event-channel.js): how its messages get to a page, and how the page says that it
 * is still there. What a topic is good for is not known here.
 */
import { USUAL_RATE } from '../../../shared/frame-rate.js';
import { now } from '../../../shared/node/clock.js';

/** An answer without an end is written by whoever has something to say (lib/event-channel.js). It is bytes: the proxy of
 * Home Assistant hands each piece of them on at once, where it would make most texts smaller and so keep them back
 * (should_compress in homeassistant/components/hassio/http.py). */
function sendInPieces(reply, { begin }) {
  reply.hijack();
  if (reply.raw.destroyed) return;
  // The last is for nginx, which many have in front of it: by itself it waits until it has some thousand bytes.
  reply.raw.writeHead(200, { 'Content-Type': 'application/octet-stream', 'X-Accel-Buffering': 'no' });
  begin(reply.raw);
}

export async function eventChannel(app, { home }) {
  /** All topics that are asked for: as it comes, or with `one` only the newest message of each. */
  app.get('/stream', async ({ tree, query }, reply) => {
    const { fps = USUAL_RATE, who = null } = query, what = [...new Set(query.what.split(','))], isOne = 'one' in query;
    const answer = home.watch({ tree, what, fps, isOne, who });
    return isOne ? answer : sendInPieces(reply, answer);
  });

  /** A page that has said who it is answers what comes to it. In return it hears what time it is here, and so does
   * whoever only wants to know that. */
  app.post('/stream/here', async ({ body: { who = null, over = false } }) => {
    const received_s = now();
    if (who !== null && over) home.presence.leave(who);
    else if (who !== null) home.presence.hear(who);
    return { received_s, sent_s: now() };
  });
}
