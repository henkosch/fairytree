/* One question to the server, or something for it. */
import { signInAgain } from './sign-in-again.js';

export const PATIENCE_MS = 5000; // for an answer

/** The address of a request about a tree; without one it is the first. */
export const about = tree => path => {
  if (!tree) return 'api/' + path;
  return `api/${path}${path.includes('?') ? '&' : '?'}tree=${encodeURIComponent(tree)}`;
};

/** Resolves to { body, late_s }, where late_s is how old the answer is on arrival. What the server refuses is an
 * error with `refused`, and its word for it as `reason`. */
export const ask = (address, patience = PATIENCE_MS) => answerTo(address, {}, patience);
/** The same for something that is sent: a file, or data. */
export function post(address, body, patience = PATIENCE_MS) {
  const isFile = body instanceof Blob;
  const data = isFile ? { body } : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
  return answerTo(address, { method: 'POST', ...data }, patience);
}
async function answerTo(address, request, patience) {
  const from = performance.now();
  const response = await fetch(address, { ...request, signal: AbortSignal.timeout(patience) });
  if (response.status === 401) return signInAgain();
  if (!response.ok) {
    const answer = await response.json().catch(() => ({}));
    const { status } = response;
    const error = new Error(`${address}: ${status}`);
    throw Object.assign(error, { refused: true, status, reason: answer.error ?? '', answer });
  }
  return { body: await response.json(), late_s: (performance.now() - from) / 2000 };
}
