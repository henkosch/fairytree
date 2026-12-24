/* A panel is drawn anew while somebody uses it: they must not notice
 * (frontend/ui/rebuild.js). */
import assert from 'node:assert/strict';
import test from 'node:test';
import { element, fakePage } from './help/fake-page.js';

fakePage();
const i18n = await import('../frontend/ui/i18n.js');
const { button, el } = await import('../frontend/ui/dom.js');
const { keyed, rebuild, removing } = await import('../frontend/ui/rebuild.js');
const { openLights } = await import('../frontend/panels/setup/lights.js');
await i18n.need('setup');

const inputOf = (box, key) => box.querySelector(`[data-key="${key}"]`);
/** Somebody is typing: the cursor stands behind what is there. */
function type(input, text) {
  input.focus();
  input.value = text;
  input.selectionStart = input.selectionEnd = text.length;
}

test('a field that is used again in the new drawing keeps the focus and the cursor', () => {
  const box = element('div');
  const address = keyed('address', el('input', { type: 'text' }));
  const draw = () => rebuild(box, () => [el('details', {}, el('summary', {}, 'By hand'), address)]);
  draw();
  type(address, '192.0');
  draw();
  assert.equal(document.activeElement, address);
  assert.deepEqual(address.selection, [5, 5]);
});

/** The lights in the setup, and a search that lasts until answer() is called. */
function openSearch() {
  const box = element('div');
  const panel = {
    answers: () => ({ strings: [], keep: false, had: false }),
    draw: () => rebuild(box, () => lights.draw()),
    isOpen: () => true,
    trees: () => null,
    complain() {},
    troubleAt: () => null,
  };
  const drivers = [{ id: 'made-up', name: 'Made-up lights', settings: [{ key: 'address', required: true }], help: {} }];
  const search = { times: 0, found: null };
  const requests = {
    search() {
      search.times++;
      return new Promise(resolve => {
        search.found = resolve;
      });
    },
  };
  const lights = openLights({ requests, drivers, panel });
  panel.draw();
  return { box, lights, search, answer: () => search.found({ found: [], port_taken: false }) };
}

test('an address can be typed while a search for lights comes to its end', async () => {
  const { box, lights, answer } = openSearch();
  const searching = lights.search();
  type(inputOf(box, 'hand-address'), '192.0');
  answer();
  await searching;
  const field = inputOf(box, 'hand-address');
  assert.equal(document.activeElement, field);
  assert.equal(field.value, '192.0');
});

/** Rows with a button to blink and one to remove each, and what one presses in them. */
function rowsOf(...names) {
  const box = element('div');
  let all = names;
  const rowOf = (name, i) => {
    const remove = button('Remove', () => {
      all = all.filter(one => one !== name);
      draw();
    });
    return el('li', {}, button(`Blink ${name}`), removing(`remove${i}`, remove));
  };
  const draw = () => rebuild(box, () => [...all.map(rowOf), button('Search')]);
  draw();
  return {
    all: () => all,
    draw,
    /** The button to remove the one with that number. */
    remove: i => inputOf(box, `remove${i}`),
    /** Enter, on whatever has the focus. */
    enter: () => document.activeElement.onclick?.({}),
  };
}

test('Enter pressed twice on "Remove" removes one, wherever it stands', () => {
  for (const [at, left, next] of [
    [3, ['A', 'B', 'C'], 'Search'],
    [1, ['A', 'C', 'D'], 'Blink D'],
  ]) {
    const rows = rowsOf('A', 'B', 'C', 'D');
    rows.remove(at).focus();
    rows.enter();
    assert.equal(document.activeElement.textContent, next);
    rows.enter();
    assert.deepEqual(rows.all(), left);
  }
});

test('a button in closed details does not get the focus: nobody would see it', () => {
  const box = element('div');
  const draw = (...first) =>
    rebuild(box, () => [...first, button('Search'), el('details', {}, el('summary', {}, 'By hand'), button('Add'))]);
  draw(removing('remove0', button('Remove')));
  inputOf(box, 'remove0').focus();
  document.activeElement.onclick = () => {};
  document.activeElement.dataset.isDone = 'true';
  draw();
  assert.equal(document.activeElement.textContent, 'Search');
  // The only one that is left is out of sight.
  document.activeElement.dataset.isDone = 'true';
  rebuild(box, () => [el('details', {}, button('Add'))]);
  assert.equal(document.activeElement, null);
});

test('a button that removes something keeps the focus while the panel is drawn anew', () => {
  const rows = rowsOf('A', 'B');
  rows.remove(1).focus();
  rows.draw();
  assert.equal(document.activeElement, rows.remove(1));
});

test('the button that searches keeps the focus while it searches, and does not search twice', async () => {
  const { box, lights, search, answer } = openSearch();
  inputOf(box, 'search').focus();
  const searching = lights.search();
  assert.equal(document.activeElement, inputOf(box, 'search'));
  assert.ok(!document.activeElement.disabled);
  document.activeElement.onclick();
  assert.equal(search.times, 1);
  answer();
  await searching;
  assert.equal(document.activeElement, inputOf(box, 'search'));
});

test('what stands at the place of a control that is gone gets the focus, but no text field', () => {
  const box = element('div');
  const draw = (...children) => rebuild(box, () => children);
  draw(button('First'), button('Second'));
  box.children[1].focus();
  draw(button('First'), el('input', { type: 'text' }), button('Third'));
  assert.equal(document.activeElement, box.children[2]);
});
