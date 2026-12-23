/* Something small that opens beside its button and lies over whatever is there: a
 * menu, the brightness. It goes when somebody presses or goes elsewhere, or with Escape.
 */

/** `button` opens and closes `box`, both from index.html. */
export function createFlap(button, box) {
  function set(isOpen) {
    if (isOpen === !box.hidden) return;
    box.hidden = !isOpen;
    button.setAttribute('aria-expanded', isOpen);
    const change = isOpen ? addEventListener : removeEventListener;
    for (const event of ['pointerdown', 'focusin']) change(event, leave, true);
    change('keydown', escape, true);
  }
  const close = () => set(false);
  function leave({ target }) {
    if (!box.contains(target) && !button.contains(target)) close();
  }
  /** Only this goes: the page has an Escape of its own. */
  function escape(event) {
    if (event.key !== 'Escape') return;
    event.stopPropagation();
    close();
    button.focus();
  }
  button.onclick = () => set(box.hidden);
  return { close };
}
