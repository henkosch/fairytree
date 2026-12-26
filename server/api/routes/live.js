/* Pictures from a page to the lights. */
import { Refused, need } from '../../lib/http.js';

/** Pictures for the tree are a second of 5000 LEDs at most. */
const LARGEST = 0.45e6;

export async function live(app) {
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
