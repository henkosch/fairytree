/* The microphone of the phone or the computer that has the page open. What it hears
 * goes to one function of this page and nowhere else.
 */

/** Why it cannot be used at all here, or null. A browser gives it only to pages that came over https, or from this very
 * computer; to others it does not even say that there is one. */
export function whyNoMicrophone() {
  if (navigator.mediaDevices?.getUserMedia && typeof AudioWorkletNode === 'function') return null;
  return isSecureContext ? 'old' : 'insecure';
}

/** The sound as it is: what makes a voice clear takes music for noise, and evens out what the beat is made of. */
const AS_IT_IS = { echoCancellation: false, noiseSuppression: false, autoGainControl: false };
/** What the browser's own names for trouble mean. */
const TROUBLE = {
  NotAllowedError: 'refused',
  SecurityError: 'refused',
  NotFoundError: 'none',
  NotReadableError: 'busy',
  AbortError: 'busy',
  TimeoutError: 'slow',
};
/** So long the sound may take to start once the person has said yes. */
const PATIENCE_MS = 10000;

/** What `promise` comes to; an error as soon as `signal` says that it is over. */
const unless = (signal, promise) =>
  new Promise((resolve, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason), { once: true });
    if (signal.aborted) reject(signal.reason);
    promise.then(resolve, reject);
  });

/** Leads the sound of a stream to what `start(rate)` returns. */
async function listen({ stream, context, start, signal }) {
  await unless(signal, context.audioWorklet.addModule(new URL('./ear.js', import.meta.url)));
  await unless(signal, context.resume());
  const ear = new AudioWorkletNode(context, 'ear', { channelCount: 1, channelCountMode: 'explicit' });
  const hear = start(context.sampleRate);
  ear.port.onmessage = ({ data }) => {
    if (!signal.aborted) hear(data);
  };
  context.createMediaStreamSource(stream).connect(ear);
  // A browser asks only those for sound that lead to its loudspeaker. This one is silent.
  ear.connect(context.destination);
}

/** Asks for the microphone; the browser asks the person. `start(rate)` is called with the samples of a second when it is
 * there, and returns what hears them; `lost()` when it is taken away. It is let go as soon as `signal` says so, however
 * far it has come. Resolves when it listens, or it is an error with `why`: refused, none, busy, slow or failed. */
export async function openMicrophone({ start, lost, signal }) {
  const ending = new AbortController();
  signal.addEventListener('abort', () => ending.abort(signal.reason), { once: true });
  let patience = 0;
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: AS_IT_IS });
    const letGo = () => {
      for (const track of stream.getTracks()) track.stop();
    };
    // It may have been over before the person said yes.
    if (signal.aborted) letGo();
    signal.throwIfAborted();
    ending.signal.addEventListener('abort', letGo, { once: true });
    for (const track of stream.getTracks()) track.onended = lost;
    patience = setTimeout(() => ending.abort(new DOMException('no sound', 'TimeoutError')), PATIENCE_MS);
    const context = new AudioContext({ latencyHint: 'interactive' });
    ending.signal.addEventListener('abort', () => context.close().catch(() => {}), { once: true });
    await listen({ stream, context, start, signal: ending.signal });
  } catch (e) {
    ending.abort(e);
    throw Object.assign(new Error(e.message), { why: TROUBLE[e.name] ?? 'failed' });
  } finally {
    clearTimeout(patience);
  }
}
