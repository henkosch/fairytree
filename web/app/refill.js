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
const nameOf = control => control.getAttribute('aria-label') ?? control.textContent;
/** Returns a function that finds the same control again when everything in the box was made anew: by
 * its key, or else at the same place, if it still has the same name. */
function findAgain(control, box) {
  const { key } = control.dataset;
  if (key !== undefined) return () => byKey(box, key);
  const at = controlsIn(box).indexOf(control);
  const name = nameOf(control);
  return () => {
    const there = controlsIn(box)[at];
    return there && nameOf(there) === name ? there : null;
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

/** Puts these children into the box, in place of those that are there. One that is null is left out. */
export function refill(box, ...children) {
  const active = box.contains(document.activeElement) ? document.activeElement : null;
  const again = active && findAgain(active, box);
  const openAgain = keepOpen(box);
  const selection = active?.type === 'text' ? [active.selectionStart, active.selectionEnd] : null;
  box.replaceChildren(...children.filter(child => child !== null));
  openAgain();
  const control = again?.();
  if (!control) return;
  control.focus({ preventScroll: true });
  if (selection) control.setSelectionRange(...selection);
}

/** Gives the control with that key the focus, if there is one. */
export const focusOn = (box, key, { preventScroll = true } = {}) => byKey(box, key)?.focus({ preventScroll });
