/* The microphone of the phone or the computer that has the page open. What it hears
 * goes to one function of this page and nowhere else.
 */
import { listenUntil } from '../../ui/audio-session.js';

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
  OverconstrainedError: 'none',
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

/** Names of Chrome for one that is in the list under its own name, too. */
const TWICE = ['default', 'communications'];
/** Those of this device, [{ id, label }]. Their names are only told to a page that may listen; before that there are
 * none. */
export async function listMicrophones() {
  const all = (await navigator.mediaDevices?.enumerateDevices?.().catch(() => [])) ?? [];
  return all
    .filter(({ kind, label, deviceId }) => kind === 'audioinput' && label && !TWICE.includes(deviceId))
    .map(({ deviceId: id, label }) => ({ id, label }));
}
/** Calls tell() when one is plugged in or out. Returns what ends that. */
export function watchMicrophones(tell) {
  navigator.mediaDevices?.addEventListener?.('devicechange', tell);
  return () => navigator.mediaDevices?.removeEventListener?.('devicechange', tell);
}

const soundOf = id =>
  navigator.mediaDevices.getUserMedia({ audio: { ...AS_IT_IS, ...(id && { deviceId: { exact: id } }) } });
const isGone = e => ['OverconstrainedError', 'NotFoundError'].includes(e.name);
function letGoOf(stream) {
  for (const track of stream.getTracks()) track.stop();
}
/** The sound of the microphone { id, label }, or of the usual one if that is gone or none is wanted: { stream,
 * isMissing }. Safari gives them other ids from time to time, so then it is looked for by its name. */
async function soundFrom(wanted) {
  try {
    return { stream: await soundOf(wanted?.id), isMissing: false };
  } catch (e) {
    if (!wanted || !isGone(e)) throw e;
  }
  const usual = await soundOf(null);
  const same = (await listMicrophones()).find(({ label }) => label === wanted.label);
  if (!same) return { stream: usual, isMissing: true };
  letGoOf(usual);
  return { stream: await soundOf(same.id), isMissing: false };
}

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

/** Asks for the microphone; the browser asks the person. `wanted` is one of listMicrophones(), null for the usual one.
 * `start(rate)` is called with the samples of a second when it is
 * there, and returns what hears them; `lost()` when it is taken away. It is let go as soon as `signal` says so, however
 * far it has come. Resolves when it listens, to { isMissing }: the wanted one is gone, and the usual one listens; or it is an error with `why`: refused, none, busy, slow or failed. */
export async function openMicrophone({ wanted, start, lost, signal }) {
  const ending = new AbortController();
  signal.addEventListener('abort', () => ending.abort(signal.reason), { once: true });
  let patience = 0;
  listenUntil(ending.signal);
  try {
    const { stream, isMissing } = await soundFrom(wanted);
    const letGo = () => letGoOf(stream);
    // It may have been over before the person said yes.
    if (signal.aborted) letGo();
    signal.throwIfAborted();
    ending.signal.addEventListener('abort', letGo, { once: true });
    for (const track of stream.getTracks()) track.onended = lost;
    patience = setTimeout(() => ending.abort(new DOMException('no sound', 'TimeoutError')), PATIENCE_MS);
    const context = new AudioContext({ latencyHint: 'interactive' });
    ending.signal.addEventListener('abort', () => context.close().catch(() => {}), { once: true });
    await listen({ stream, context, start, signal: ending.signal });
    return { isMissing };
  } catch (e) {
    ending.abort(e);
    throw Object.assign(new Error(e.message), { why: TROUBLE[e.name] ?? 'failed' });
  } finally {
    clearTimeout(patience);
  }
}
