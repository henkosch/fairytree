/* Small pieces the panels are built from. */
export const el = (tag, props = {}, ...children) => { const e = Object.assign(document.createElement(tag), props); e.append(...children); return e; };
export const button = (text, onclick, className = 'plain') => el('button', { type: 'button', className, textContent: text, onclick });

/** A slider with its name and its value in words. `set` is called while it is dragged. */
export function slider(name, { min, max, step }, value, say, set) {
  const input = el('input', { type: 'range', min, max, step, value }), shown = el('output', {}, say(value));
  input.setAttribute('aria-valuetext', say(value));
  input.oninput = () => { const v = Number(input.value); shown.textContent = say(v); input.setAttribute('aria-valuetext', say(v)); set(v); };
  return el('label', { className: 'slider' }, el('span', {}, name), shown, input);
}

/** An on/off switch: `set(on)` when it is tapped. */
export function toggle(name, on, set) {
  const b = el('button', { type: 'button', className: 'toggle', onclick: () => set(!on) }, el('i'), el('span', {}, name));
  b.setAttribute('role', 'switch'); b.setAttribute('aria-checked', on);
  return b;
}

/** A button that asks once more before it does something for good. */
export function careful(text, question, act) {
  const b = button(text, () => {
    if (b.classList.contains('sure')) return act();
    b.classList.add('sure'); b.textContent = question;
    setTimeout(() => { b.classList.remove('sure'); b.textContent = text; }, 4000);
  });
  return b;
}

/** Draws a box anew without taking the keyboard's place away: what stands where the focus was gets it back. */
export function refill(box, ...children) {
  const places = () => [...box.querySelectorAll('button, input, select')], at = places().indexOf(document.activeElement);
  box.replaceChildren(...children);
  if (at >= 0) places()[at]?.focus({ preventScroll: true });
}
