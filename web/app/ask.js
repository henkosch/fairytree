/* One question to the server. */
import { signInAgain } from './panels/code/requests.js';

const PATIENCE_MS = 5000; // for an answer

/** The address of a request about a tree; without one it is the first. */
export const about = tree => path => {
  if (!tree) return 'api/' + path;
  return `api/${path}${path.includes('?') ? '&' : '?'}tree=${encodeURIComponent(tree)}`;
};

function postOf(body) {
  if (body === undefined) return {};
  if (body instanceof Blob) return { method: 'POST', body };
  return { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
}
/** Resolves to { body, late_s }, where late_s is how old the answer is on arrival. What the server refuses is an
 * error with `refused`, and its word for it as `reason`. */
export async function ask(address, body, patience = PATIENCE_MS) {
  const from = performance.now();
  const response = await fetch(address, { ...postOf(body), signal: AbortSignal.timeout(patience) });
  // A password was set, or changed: the server has a sign-in page in our place.
  if (response.status === 401) return signInAgain();
  if (!response.ok) {
    const answer = await response.json().catch(() => ({}));
    const { status } = response;
    const error = new Error(`${address}: ${status}`);
    throw Object.assign(error, { refused: true, status, reason: answer.error ?? '', answer });
  }
  return { body: await response.json(), late_s: (performance.now() - from) / 2000 };
}
