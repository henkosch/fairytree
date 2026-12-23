/* Lights that the search does not see: their owner says what they are. These
 * forms are made once, so nothing typed in them gets lost when the panel is drawn anew.
 */
import { button, el } from '../../ui/dom.js';
import { t } from '../../ui/i18n.js';
import { keyed } from '../../ui/refill.js';
import { UNKNOWN_LEDS } from './answers.js';

const MOST_LEDS = 2000;
/** What drivers ask for, as far as we have words for it; the rest is called what the driver calls it. */
const FIELDS = { address: 'setup.address', leds: 'setup.leds' };

const field = (label, input) => el('label', { className: 'setup-field' }, label, input);
export const ledsInput = props => el('input', { type: 'number', min: 1, max: MOST_LEDS, ...props });
/** A whole number, or null for whatever is none. */
export const wholeNumber = input => Math.round(Number(input.value)) || null;
const addButton = () => el('div', { className: 'row' }, Object.assign(button(t('setup.add')), { type: 'submit' }));

/** A kind of lights, and what its driver needs to know. `add(lights)` adds them, `isKnown(lights)` says whether
 * they are there already, and `ask(lights)` resolves to what they say about themselves, or to nothing if they are
 * silent. */
export function byHand({ drivers, add, isKnown, ask }) {
  const kinds = drivers.filter(driver => driver.id !== 'simulated');
  const options = kinds.map(({ id, name }) => el('option', { value: id, textContent: name }));
  const kind = keyed('kind', el('select', {}, ...options));
  const fields = el('div', { className: 'setup-form' });
  const note = el('p', { className: 'note' });
  let inputs = {}; // key of a setting -> its input

  function inputFor(key) {
    return keyed(
      `hand-${key}`,
      key === 'leds' ? ledsInput() : el('input', { type: 'text', autocapitalize: 'off', spellcheck: false }),
    );
  }
  function drawFields() {
    // An id is what lights say about themselves.
    const settings = kinds.find(driver => driver.id === kind.value).settings.filter(({ key }) => key !== 'id');
    inputs = Object.fromEntries(settings.map(({ key }) => [key, inputFor(key)]));
    note.textContent = '';
    fields.replaceChildren(
      ...settings.map(({ key, label }) => field(FIELDS[key] ? t(FIELDS[key]) : label, inputs[key])),
    );
  }
  function described() {
    const values = Object.entries(inputs).map(([key, input]) => [
      key,
      key === 'leds' ? wholeNumber(input) : input.value.trim(),
    ]);
    return { driver: kind.value, ...Object.fromEntries(values) };
  }
  function finish(lights, how) {
    drawFields();
    add(lights, how);
  }
  async function submitted(event) {
    event.preventDefault();
    const lights = described();
    const refuse = () => {
      note.textContent = t('setup.wrong_address');
      inputs.address.focus();
    };
    if ('address' in lights && !lights.address) return refuse();
    if (isKnown(lights)) {
      note.textContent = t('setup.twice');
      return;
    }
    if (!lights.address) return finish(lights);
    note.textContent = t('setup.asking');
    const answer = await ask(lights);
    if (answer?.isNowhere) return refuse();
    if (!answer) return finish(lights, { isSilent: true });
    // What their owner says counts more.
    finish({ ...lights, ...answer, ...(lights.leds && { leds: lights.leds }) });
  }
  kind.onchange = drawFields;
  drawFields();
  const form = el('form', { className: 'setup-form', onsubmit: submitted });
  form.append(field(t('setup.kind'), kind), fields, addButton(), note);
  return form;
}

/** Only on the screen, for whoever has no lights yet or thinks about more of them. */
export function byGuess({ add }) {
  const leds = keyed('simulated-leds', ledsInput({ required: true, inputMode: 'numeric', value: UNKNOWN_LEDS }));
  function submitted(event) {
    event.preventDefault();
    add({ driver: 'simulated', leds: wholeNumber(leds) });
  }
  const form = el('form', { className: 'setup-form', onsubmit: submitted });
  form.append(el('p', { className: 'note' }, t('setup.simulated_note')), field(t('setup.leds'), leds), addButton());
  return form;
}
