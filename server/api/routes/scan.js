/* Measuring with the videos of a phone where every LED is. What is done is in scan/scan.js, one for each tree. */
import { withBytes } from '../../lib/http.js';
import { PIECE } from '../../scan/scan-videos.js';

/** All of these answer with how far the scan is. */
const ACTIONS = ['pattern', 'point', 'remove', 'settle', 'use', 'by_hand', 'back'];

export async function scan(app) {
  app.get('/scan/state', async ({ tree }) => tree.scan.state());
  app.get('/scan/map', async ({ tree }) => tree.scan.map());
  for (const action of ACTIONS) app.post(`/scan/${action}`, async ({ tree, body }) => tree.scan.act(action, body));
  app.post('/scan/video', async ({ tree, body }) => tree.scan.announce(body));
  app.register(withBytes(bytes => bytes.post('/scan/upload', { bodyLimit: PIECE }, async ({ tree, query, raw }) => (
    tree.scan.receive(raw, query)
  ))));
}
