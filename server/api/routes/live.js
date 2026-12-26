/* Pictures from a page to the lights, and from the lights to a page. */
import { USUAL_RATE } from '../../../shared/frame-rate.js';
import { now } from '../../../shared/node/clock.js';
import { Refused, need } from '../../lib/http.js';

/** Pictures for the tree are a second of 5000 LEDs at most. */
const LARGEST = 0.45e6;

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

export async function live(app, { home, plays }) {
  /** What covers the show on the lights, what its effect moves to, and what the microphone devices say: as it comes, or
   * with `one` only the newest. */
  app.get('/stream', async ({ tree, query }, reply) => {
    const { fps = USUAL_RATE, who = null } = query, what = [...new Set(query.what.split(','))], isOne = 'one' in query;
    // Only the computer that plays the lights listens to the devices.
    need(plays || !what.includes('sound'), 409, 'no players');
    const answer = home.watch({ tree, what, fps, isOne, who });
    return isOne ? answer : sendInPieces(reply, answer);
  });

  /** A page that has said who it is answers what comes to it; and in return hears what time it is here. */
  app.post('/stream/here', async ({ body: { who, over = false } }) => {
    const received_s = now();
    if (over) home.presence.leave(who);
    else home.presence.hear(who);
    return { received_s, sent_s: now() };
  });

  // Pictures of what somebody is writing, never the code.
  app.post('/live/begin', async ({ tree }) => tree.live.begin());
  app.post('/live/stop', async ({ tree, body: { token } }) => tree.live.stop(token));
  app.register(async bytes => {
    bytes.removeAllContentTypeParsers();
    bytes.addContentTypeParser('application/octet-stream', { parseAs: 'buffer' }, async (request, pictures) => pictures);
    // No website can send that kind without asking first, and it would be refused.
    bytes.addContentTypeParser('*', async () => {
      throw new Refused(415, 'send the bytes of the pictures');
    });
    bytes.post('/live/pictures', { bodyLimit: LARGEST }, async ({ tree, headers, query: { from }, body }) => {
      const token = headers['live-token'];
      need(token, 400, 'Live-Token');
      return tree.live.pictures(token, from, body);
    });
  });
}
