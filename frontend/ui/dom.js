/* Small pieces that the page and its panels are built from. */
import { t } from './i18n.js';

/** One of the elements that index.html has. */
export const byId = id => document.getElementById(id);

/** An element with these properties and children; a child that is null is left out. */
export function el(tag, props = {}, ...children) {
  const element = Object.assign(document.createElement(tag), props);
  element.append(...children.filter(child => child !== null));
  return element;
}
export function button(text, onclick, className = 'plain') {
  return el('button', { type: 'button', className, textContent: text, onclick });
}

/** One of the pictures in index.html. */
export function icon(name) {
  const picture = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const use = document.createElementNS(picture.namespaceURI, 'use');
  use.setAttribute('href', '#i-' + name);
  picture.setAttribute('aria-hidden', 'true');
  picture.append(use);
  return picture;
}
/** What a button with only a picture on it does. */
export function label(control, text) {
  control.title = text;
  control.setAttribute('aria-label', text);
}
/** A round button with nothing but a picture on it. */
export function iconButton(name, text, onclick, props = {}) {
  const round = el('button', { type: 'button', className: 'round', onclick, ...props }, icon(name));
  label(round, text);
  return round;
}

/** Gives a button that is in index.html another picture and another meaning, by the key of its text. If
 * there are words on it, they are the same, or those of `short`. */
export function turnInto(control, picture, key, short = key) {
  control.querySelector('use').setAttribute('href', '#i-' + picture);
  control.dataset.tLabel = key;
  label(control, t(key));
  const words = control.querySelector('span');
  if (!words) return;
  words.dataset.t = short;
  words.textContent = t(short);
}

/** A slider with its name and its value in words. `set` is called while it is dragged. */
export function slider(name, { min, max, step }, value, say, set) {
  const input = el('input', { type: 'range', min, max, step, value });
  const shown = el('output', {}, say(value));
  input.setAttribute('aria-label', name); // the label is that of its first control, and the output counts as one
  input.setAttribute('aria-valuetext', say(value));
  input.oninput = () => {
    const now = Number(input.value);
    shown.textContent = say(now);
    input.setAttribute('aria-valuetext', say(now));
    set(now);
  };
  return el('label', { className: 'slider' }, el('span', {}, name), shown, input);
}

/** An on/off switch: `set(on)` when it is tapped. */
export function toggle(name, on, set) {
  const change = () => set(!on);
  const control = el(
    'button',
    { type: 'button', className: 'toggle bare', onclick: change },
    el('i'),
    el('span', {}, name),
  );
  control.setAttribute('role', 'switch');
  control.setAttribute('aria-checked', on);
  return control;
}

/** The field of a thing's name. It holds a real name from the start, never a grey
 * one that is gone at the first tap; whoever leaves it empty gets the one before back. */
export function nameInput(name, props = {}) {
  const input = el('input', { type: 'text', maxLength: 60, value: name, ...props });
  // The one it had when somebody came to it: deleting it letter by letter leaves the first one at last.
  let before = name;
  input.addEventListener('focusin', () => {
    if (input.value.trim()) before = input.value;
  });
  input.addEventListener('focusout', () => {
    if (input.value.trim()) return;
    input.value = before;
    input.dispatchEvent(new Event('input'));
  });
  return input;
}

const SURE_MS = 4000; // how long it waits for the second tap
/** A button that asks once more before it does something for good. */
export function careful(text, question, act) {
  const control = button(text, () => {
    if (control.classList.contains('sure')) return act();
    control.classList.add('sure');
    control.textContent = question;
    setTimeout(() => {
      control.classList.remove('sure');
      control.textContent = text;
    }, SURE_MS);
  });
  control.dataset.removes = ''; // the focus never comes to it by itself (rebuild.js)
  return control;
}

/** The styles of a panel, for as long as it is open: { ready, remove() }. `ready` resolves when the page has them,
 * or if they cannot be had. */
export function addStyles(address) {
  const link = el('link', { rel: 'stylesheet', href: address });
  const ready = new Promise(done => {
    link.onload = done;
    link.onerror = done;
  });
  document.head.append(link);
  return { ready, remove: () => link.remove() };
}
