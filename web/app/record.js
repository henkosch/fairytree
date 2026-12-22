/* index.html?record: only the bare tree, from a fixed place, for filming the
 * cards' videos (tools/record-clips.js).
 */
import { EFFECTS } from '../effects/index.js';

const wait = ms => new Promise(r => setTimeout(r, ms));

export function record(view, connection) {
  view.lookFrom([3.35, 1.25, 3.15], [0.95, 0.98, 0.95]);
  /** Films an effect with its own settings from that second on, and hands the video to the server. */
  window.recordClip = async (id, from = 4, seconds = 7) => {
    const effect = EFFECTS.find(e => e.id === id);
    await view.ready();
    view.play(effect, {}, { at: from, blend: 0 }); await wait(300); view.play(effect, {}, { at: from, blend: 0 });
    const film = new MediaRecorder(view.canvas.captureStream(30), { mimeType: 'video/webm;codecs=vp9', videoBitsPerSecond: 10e6 });
    const chunks = [], stopped = new Promise(r => { film.onstop = r; });
    film.ondataavailable = ev => chunks.push(ev.data);
    film.start(); await wait(seconds * 1000); film.stop(); await stopped;
    try { await connection.saveClip(id, new Blob(chunks, { type: 'video/webm' })); return 'ok'; } catch (e) { return 'failed: ' + e.message; }
  };
}
