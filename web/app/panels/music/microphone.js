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
};

/** Asks for the microphone; the browser asks the person. `start(rate)` is called with the samples of a second when it is
 * there, and returns what hears them; `lost()` when it is taken away. Resolves to { close() }, or it is an error with
 * `why`: refused, none, busy or failed. */
export async function openMicrophone({ start, lost }) {
  let stream = null;
  let context = null;
  function close() {
    for (const track of stream?.getTracks() ?? []) track.stop();
    stream = null;
    context?.close();
    context = null;
  }
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: AS_IT_IS });
    for (const track of stream.getTracks()) track.onended = lost;
    context = new AudioContext({ latencyHint: 'interactive' });
    await context.audioWorklet.addModule(new URL('./ear.js', import.meta.url));
    await context.resume();
    const ear = new AudioWorkletNode(context, 'ear', { channelCount: 1, channelCountMode: 'explicit' });
    const hear = start(context.sampleRate);
    ear.port.onmessage = ({ data }) => {
      if (stream) hear(data);
    };
    context.createMediaStreamSource(stream).connect(ear);
    // A browser asks only those for sound that lead to its loudspeaker. This one is silent.
    ear.connect(context.destination);
  } catch (e) {
    close();
    throw Object.assign(new Error(e.message), { why: TROUBLE[e.name] ?? 'failed' });
  }
  return { close };
}
