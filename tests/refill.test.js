/* A panel is drawn anew while somebody uses it: they must not notice
 * (web/app/ui/refill.js). */
import assert from 'node:assert/strict';
import test from 'node:test';
import { element, fakePage } from './help/fake-page.js';

fakePage();
const i18n = await import('../web/app/ui/i18n.js');
const { button, el } = await import('../web/app/ui/dom.js');
const { keyed, refill } = await import('../web/app/ui/refill.js');
const { openLights } = await import('../web/app/panels/setup/lights.js');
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
  const draw = () => refill(box, () => [el('details', {}, el('summary', {}, 'By hand'), address)]);
  draw();
  type(address, '192.0');
  draw();
  assert.equal(document.activeElement, address);
  assert.deepEqual(address.selection, [5, 5]);
});

test('an address can be typed while a search for lights comes to its end', async () => {
  const box = element('div');
  let found;
  const panel = {
    answers: () => ({ strings: [], keep: false, had: false }),
    draw: () => refill(box, () => lights.draw()),
    isOpen: () => true,
    trees: () => null,
    complain() {},
    troubleAt: () => null,
  };
  const drivers = [{ id: 'made-up', name: 'Made-up lights', settings: [{ key: 'address', required: true }], help: {} }];
  const requests = { search: () => new Promise(resolve => (found = resolve)) };
  const lights = openLights({ requests, drivers, panel });
  panel.draw();
  const searching = lights.search();
  type(inputOf(box, 'hand-address'), '192.0');
  found({ found: [], port_taken: false });
  await searching;
  const field = inputOf(box, 'hand-address');
  assert.equal(document.activeElement, field);
  assert.equal(field.value, '192.0');
});

test('what stands at the place of a control that is gone gets the focus, but no text field', () => {
  const box = element('div');
  const draw = (...children) => refill(box, () => children);
  draw(button('First'), button('Second'));
  box.children[1].focus();
  draw(button('First'), el('input', { type: 'text' }), button('Third'));
  assert.equal(document.activeElement, box.children[2]);
});
