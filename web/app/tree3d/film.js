/* Records what a canvas shows as a video, in the visitor's own browser. */

// An mp4 plays everywhere. Safari records nothing else, Chrome and Edge know it
// too by now; Firefox and older ones record webm.
const KINDS = ['video/mp4;codecs=avc1.4d401f', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm'];
const kind = () =>
  typeof MediaRecorder === 'undefined' ? undefined : KINDS.find(k => MediaRecorder.isTypeSupported(k));

export const canFilm = canvas => !!canvas?.captureStream && !!kind();

/** Films for so many seconds: { video, ending }, or null if `signal` ended it before. An error if nothing came of
 * it: on a busy computer the recorder may not have got a single picture. */
export async function film(canvas, seconds, signal) {
  if (signal?.aborted) return null;
  const camera = new MediaRecorder(canvas.captureStream(30), { mimeType: kind(), videoBitsPerSecond: 10e6 });
  const chunks = [];
  camera.ondataavailable = ev => chunks.push(ev.data);
  const stopped = new Promise((done, failed) => {
    camera.onstop = done;
    camera.onerror = ev => failed(ev.error || new Error('not recorded'));
  });
  camera.start();
  await Promise.race([
    new Promise(r => setTimeout(r, seconds * 1000)),
    new Promise(r => signal?.addEventListener('abort', r)),
    stopped,
  ]);
  if (camera.state !== 'inactive') camera.stop();
  await stopped;
  camera.stream.getTracks().forEach(track => track.stop());
  if (signal?.aborted) return null;
  const type = kind().split(';')[0];
  const video = new Blob(chunks, { type });
  if (!video.size) throw new Error('the recording is empty');
  return { video, ending: type.slice(6) };
}
