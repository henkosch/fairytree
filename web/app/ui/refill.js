/* Drawing a panel anew. Panels make all their elements again whenever something
 * has changed; whoever is using one of them must not notice. So what has the
 * focus gets it back, the text that is selected stays selected, and what
 * somebody has opened stays open.
 */

/** Gives a control a key that is the same whenever it is made again. It is needed where the
 * order or the name of the controls may change. */
export function keyed(key, control) {
  control.dataset.key = key;
  return control;
}
const byKey = (box, key) => box.querySelector(`[data-key="${CSS.escape(key)}"]`);

const controlsIn = box => [...box.querySelectorAll('button, input, select, summary')];
/** What a person calls it. */
function nameOf(control) {
  const label = control.matches('input, select') ? control.closest('label')?.querySelector('span') : control;
  return control.getAttribute('aria-label') ?? label?.textContent;
}
/** For a button that removes something at once. Pressed once more it must not remove the next one, so when it has
 * done its work the focus goes on to something harmless, and none of these ever gets it from elsewhere. `key` as
 * for keyed(). */
export function removing(key, control) {
  const act = control.onclick;
  control.onclick = event => {
    control.dataset.isDone = 'true';
    return act(event);
  };
  control.dataset.removes = '';
  return keyed(key, control);
}
/** Whether it is on the page, and not in something that is hidden or closed: only then it can have the focus. */
const isShown = control => control.checkVisibility?.() ?? control.offsetParent !== null;
const isHarmless = control =>
  control.matches('button') && !('removes' in control.dataset) && !control.disabled && isShown(control);

/** Returns a function that finds the same control again when everything in the box was made anew: by its key, or
 * else by its place and its name. If it is gone, what stands there now takes its place, for whoever uses a
 * keyboard has to go on somewhere; but never a text field, for a phone would open its keyboard, and nothing that
 * removes something. */
function findAgain(control, box) {
  const { key, isDone } = control.dataset;
  const at = controlsIn(box).indexOf(control);
  const name = nameOf(control);
  const isSame = one => one.tagName === control.tagName && nameOf(one) === name;
  function itself(controls) {
    if (isDone) return null;
    if (key !== undefined) return byKey(box, key);
    if (controls[at] && isSame(controls[at])) return controls[at];
    return 'removes' in control.dataset ? null : controls.find(one => isSame(one) && isShown(one));
  }
  return () => {
    const controls = controlsIn(box);
    return itself(controls) ?? controls.slice(at).find(isHarmless) ?? controls.slice(0, at).findLast(isHarmless);
  };
}

const summaryOf = details => details.querySelector('summary')?.textContent;
/** Returns a function that opens again what is open in the box now. */
function keepOpen(box) {
  const open = [...box.querySelectorAll('details')].filter(one => one.open).map(summaryOf);
  return () => {
    for (const one of box.querySelectorAll('details')) if (open.includes(summaryOf(one))) one.open = true;
  };
}

/** Draws the box anew: `build()` returns the children, in place of those that are there; one that is null is left
 * out. It is a function because a panel may use elements of before again: already putting one of them somewhere
 * else takes the focus away, so what is used has to be known before anything is built. */
export function refill(box, build) {
  const active = box.contains(document.activeElement) ? document.activeElement : null;
  const again = active && findAgain(active, box);
  const openAgain = keepOpen(box);
  const selection = active?.type === 'text' ? [active.selectionStart, active.selectionEnd] : null;
  box.replaceChildren(...build().filter(child => child !== null));
  openAgain();
  const control = again?.();
  if (!control) return;
  control.focus({ preventScroll: true });
  if (selection && control.type === 'text') control.setSelectionRange(...selection);
}

/** Gives the control with that key the focus, if there is one. */
export const focusOn = (box, key, { preventScroll = true } = {}) => byKey(box, key)?.focus({ preventScroll });
