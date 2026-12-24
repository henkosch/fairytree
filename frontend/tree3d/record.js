/* index.html?record: only the bare tree, for filming the cards' videos of the
 * built-in effects one after the other (tools/record-clips.js).
 */
import { find } from '../../effects/engine/catalogue/catalogue.js';
import { film } from './film.js';

export function record(view, connection) {
  view.film(true);
  /** Films an effect with its own settings from that second on, and hands the video to the server. */
  window.recordClip = async (id, from = 4, seconds = 7) => {
    const { effect } = find(id);
    await view.ready();
    view.play(effect, {}, { at: from, blend: 0 });
    await new Promise(r => setTimeout(r, 300)); // the first frames after a change may be late
    view.play(effect, {}, { at: from, blend: 0 });
    try {
      await connection.saveClip(id, (await film(view.canvas, seconds)).video);
      return 'ok';
    } catch (e) {
      return 'failed: ' + e.message;
    }
  };
}
