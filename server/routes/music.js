/* Following a separate microphone device, and pictures of other light programs. */
import { need } from '../http.js';
import { isDevice } from '../sound-port.js';

export async function music(app, { state }) {
  /** Whether the tree follows music that a microphone device in the home hears. */
  app.post('/music', async ({ body: { on, effect, sensitivity, device }, tree }) => {
    need(device === undefined || device === null || isDevice(device), 400, 'device');
    tree.setMusic({ on, effect, sensitivity, device });
    return state(tree);
  });
  /** Whether other light programs may send pictures; `resume`: although somebody chose a show. */
  app.post('/received', async ({ body: { on, port, resume }, tree }) => {
    tree.setReceived({ on, port, resume });
    return state(tree);
  });
}
