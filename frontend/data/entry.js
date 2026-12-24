/* What the page does when it is not let in any more, that is, when an answer is 401.
 *
 * At home that means a password was set, and the server has a sign-in page in our
 * place: the page loads itself again, and there it is.
 *
 * In Home Assistant the page stands in a frame, and it is Home Assistant that says
 * no. It lets the frame in with a cookie that is good for 15 minutes and that every
 * request makes good for 15 more (home-assistant/supervisor, supervisor/ingress.py).
 * While nobody looks, nobody asks, so after a longer time the cookie is worth nothing.
 * Only the page around ours can get a new one. It does so by itself, within a minute at
 * the latest (home-assistant/frontend, src/panels/app/ha-panel-app.ts), and then ours goes
 * on as if nothing had been. But if ours loads itself again before that, all there is
 * is a bare "401: Unauthorized". So there it never does, and waits instead.
 */
const FRAMED_AT = '/api/hassio_ingress/'; // every app of Home Assistant has its page below this address
export const isInHomeAssistant = () => location.pathname.startsWith(FRAMED_AT);

/** Whether the page loads again because it has to be signed in to. */
export let signedOut = false;
/** What a request does with a 401. For the one who asked, it is as if nobody had answered: it may ask again. */
export function signInAgain() {
  if (isInHomeAssistant()) throw Object.assign(new Error('Home Assistant does not let us in'), { isShutOut: true });
  signedOut = true;
  location.reload();
  return new Promise(() => {});
}

const PATIENCE_MS = 5000;
/** Loads the page again, unless all that would come is an error: then it stays as it is. */
export async function loadAnew() {
  const answer = await fetch('api/health', { signal: AbortSignal.timeout(PATIENCE_MS) }).catch(() => null);
  if (answer?.ok) location.reload();
}

/** Loads the page of Home Assistant again, with ours in it. That is always let in, or asks who it is. */
export function loadHomeAssistant() {
  // Somebody opened the address of the frame by itself.
  if (parent === window) location.assign('/');
  else parent.location.reload();
}
