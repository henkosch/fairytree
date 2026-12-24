/* What a tree hears, for the effects that move to sound, and pictures of other light programs. */
import { need } from '../http.js';
import { isDevice } from '../sound-port.js';

export async function music(app, { state }) {
  /** Which microphone device the effects that move to sound follow. */
  app.post('/microphone', async ({ body: { sensitivity, device }, tree }) => {
    need(device === undefined || device === null || isDevice(device), 400, 'device');
    tree.setMicrophone({ ...(sensitivity !== undefined && { sensitivity }), ...(device !== undefined && { device }) });
    return state(tree);
  });
  /** What the microphone of a page hears, for the same effects: how loud it is, never sound. */
  app.post('/sound', async ({ body: { listener, made_s, pieces, over }, tree, targets }) => {
    if (over) {
      for (const target of targets) target.endPage(listener);
      return { by: null };
    }
    need(made_s !== undefined && pieces, 400, 'pieces');
    for (const target of targets) if (target !== tree) target.hearPage({ listener, made_s, pieces });
    return { by: tree.hearPage({ listener, made_s, pieces }) };
  });
  /** Whether other light programs may send pictures; `resume`: although somebody chose a show. */
  app.post('/received', async ({ body: { on, port, resume }, tree }) => {
    tree.setReceived({ on, port, resume });
    return state(tree);
  });
}
