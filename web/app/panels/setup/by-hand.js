/* Lights that the search does not see: their owner says what they are. These
 * forms are made once, so nothing typed in them gets lost when the panel is drawn anew.
 */
import { button, el } from '../../ui/dom.js';
import { t } from '../../ui/i18n.js';
import { keyed } from '../../ui/refill.js';
import { UNKNOWN_LEDS } from './answers.js';
import { field, ledsInput, openField, said, stepList, wholeNumber } from './fields.js';

const addButton = () => el('div', { className: 'row' }, Object.assign(button(t('setup.add')), { type: 'submit' }));

/** A kind of lights, and what its driver needs to know. `add(lights)` adds them, `isKnown(lights)` says whether
 * they are there already, and `ask(lights)` resolves to what they say about themselves, or to nothing if they are
 * silent. */
export function byHand({ drivers, add, isKnown, ask }) {
  const kinds = drivers.filter(driver => driver.id !== 'simulated');
  const options = kinds.map(({ id, name }) => el('option', { value: id, textContent: said(name) }));
  const kind = keyed('kind', el('select', {}, ...options));
  const fields = el('div', { className: 'setup-form' });
  const note = el('p', { className: 'note' });
  const submit = addButton();
  const chosen = () => kinds.find(driver => driver.id === kind.value);
  let answers = []; // [setting, field] of the kind that is chosen

  function drawFields() {
    const { settings, missing, silent, help } = chosen();
    // An id is what lights say about themselves.
    const asked = missing ? [] : settings.filter(({ key }) => key !== 'id');
    answers = asked.map(setting => [setting, openField(setting, { key: `hand-${setting.key}` })]);
    const elements = isRare => answers.filter(([{ rare }]) => !!rare === isRare).map(([, { element }]) => element);
    const rare = elements(true);
    note.textContent = said(missing);
    submit.hidden = !!missing;
    fields.replaceChildren(
      // For lights that can be searched the steps are told where the search is.
      ...(silent ? [stepList(help)] : []),
      ...elements(false),
      ...(rare.length ? [el('details', {}, el('summary', {}, t('setup.more')), ...rare)] : []),
    );
  }
  /** What was answered. */
  function described() {
    const values = answers.map(([{ key }, { value }]) => [key, value()]);
    return { driver: kind.value, ...Object.fromEntries(values.filter(([, value]) => value !== null)) };
  }
  function finish(lights, how) {
    drawFields();
    add(lights, how);
  }
  async function submitted(event) {
    event.preventDefault();
    const lights = described();
    const inputOf = key => answers.find(([setting]) => setting.key === key)?.[1].input;
    const refuse = () => {
      note.textContent = t('setup.wrong_address');
      inputOf('address').focus();
    };
    const unanswered = answers.find(([{ key, required }]) => required && key !== 'leds' && !(key in lights));
    if (unanswered) return unanswered[0].key === 'address' ? refuse() : unanswered[1].input.focus();
    if (isKnown(lights)) {
      note.textContent = t('setup.twice');
      return;
    }
    if (!lights.address || chosen().silent) return finish(lights);
    note.textContent = t('setup.asking');
    const answer = await ask(lights);
    if (answer?.isNowhere) return refuse();
    if (!answer) return finish(lights, { isSilent: true });
    // What their owner says counts more.
    finish({ ...answer, ...lights });
  }
  kind.onchange = drawFields;
  drawFields();
  const form = el('form', { className: 'setup-form', onsubmit: submitted });
  form.append(field(t('setup.kind'), kind), fields, submit, note);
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
