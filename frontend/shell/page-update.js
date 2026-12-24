/* The server may get a newer page while this one is open, for days in the app of
 * Home Assistant. Then it loads itself anew, as soon as that disturbs nobody.
 */
import { loadAnew } from '../data/sign-in-again.js';

const QUIET_MS = 20000; // nobody has touched it for so long

/** `mayLeave()`: nothing is open or running that would be lost. `reload()` is only another one in the tests. */
export function openPageUpdate({ realTree, mayLeave, reload = loadAnew }) {
  let ours = null; // the version of the page that this one was loaded with
  let touchedAt = Date.now();
  const touched = () => {
    touchedAt = Date.now();
  };
  for (const what of ['pointerdown', 'keydown', 'scroll']) {
    addEventListener(what, touched, { capture: true, passive: true });
  }
  document.addEventListener('visibilitychange', () => {
    // Somebody comes back to it: at once, before they begin.
    if (!document.hidden) touchedAt = -Infinity;
  });
  return realTree.listen(state => {
    if (!state?.page) return;
    ours ??= state.page;
    if (state.page !== ours && Date.now() - touchedAt > QUIET_MS && mayLeave()) reload();
  });
}
