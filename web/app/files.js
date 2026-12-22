/* Files that go out of the page, and those that come in. */
import { el } from './dom.js';

const KEPT_MS = 10000;           // a browser may need a moment until it has begun to save

/** Hands somebody a text as a file with this name. */
export function saveFile(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  el('a', { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), KEPT_MS);
}
/** Lets somebody choose a file of theirs; `use(file)` is called if they do. */
export function chooseFile(accept, use) {
  const input = el('input', { type: 'file', accept });
  input.onchange = () => {
    const [file] = input.files;
    if (file) use(file);
  };
  input.click();
}
