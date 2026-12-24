/* Something small that opens beside its button and lies over whatever is there: a
 * menu, the brightness. It goes when somebody presses or goes elsewhere, or with Escape.
 */

/** Each of `buttons` opens and closes `box`; all of them are in index.html. */
export function createPopover(box, ...buttons) {
  let usedLast = null;
  function set(isOpen) {
    if (isOpen === !box.hidden) return;
    box.hidden = !isOpen;
    for (const button of buttons) button.setAttribute('aria-expanded', isOpen);
    const change = isOpen ? addEventListener : removeEventListener;
    for (const event of ['pointerdown', 'focusin']) change(event, leave, true);
    change('keydown', escape, true);
  }
  const close = () => set(false);
  function leave({ target }) {
    if (![box, ...buttons].some(one => one.contains(target))) close();
  }
  /** Only this goes: the page has an Escape of its own. */
  function escape(event) {
    if (event.key !== 'Escape') return;
    event.stopPropagation();
    close();
    usedLast.focus();
  }
  for (const button of buttons) {
    button.onclick = () => {
      usedLast = button;
      set(box.hidden);
    };
  }
  return { close };
}
