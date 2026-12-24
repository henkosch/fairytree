/* The inputs for what a driver asks for. Its settings say which they are
 * (docs/contracts/driver.md); the page itself knows no kind of lights.
 */
import { el } from '../../ui/dom.js';
import { t } from '../../ui/i18n.js';
import { keyed } from '../../ui/rebuild.js';

const MOST_LEDS = 2000;
/** What every kind of lights has, in words of our own. */
const OURS = { address: 'setup.address', leds: 'setup.leds' };

/** What a driver says, in the page's language if it can: `text` is the same for all, or { language: text }. */
export function said(text) {
  if (typeof text !== 'object' || text === null) return text ?? '';
  return text[document.documentElement.lang] ?? text.en ?? Object.values(text)[0] ?? '';
}
/** A driver's steps for its own lights. */
export const stepList = help =>
  el('ol', { className: 'setup-steps' }, ...([said(help) || []].flat()).map(step => el('li', {}, step)));
export const labelOf = ({ key, label }) => (OURS[key] ? t(OURS[key]) : said(label));

export const field = (label, ...children) => el('label', { className: 'setup-field' }, label, ...children);
export const ledsInput = props => el('input', { type: 'number', min: 1, max: MOST_LEDS, ...props });
/** A whole number, or null for whatever is none. */
export const wholeNumber = input => (input.value.trim() === '' ? null : Math.round(Number(input.value)));

const isNumber = ({ key, from }) => key === 'leds' || Number.isFinite(from);
function numberInput({ key, from, to, preset }) {
  if (key === 'leds') return ledsInput({ inputMode: 'numeric' });
  return el('input', { type: 'number', inputMode: 'numeric', min: from, max: to, placeholder: preset ?? '' });
}
/** The first choice is no answer: it is what the driver takes by itself. */
function choiceInput({ choices, preset }) {
  const others = choices.filter(choice => choice !== preset);
  const usual = el('option', { value: '', textContent: preset ?? t('setup.usual') });
  return el('select', {}, usual, ...others.map(choice => el('option', { value: choice, textContent: choice })));
}
function inputFor(setting) {
  if (setting.choices) return choiceInput(setting);
  if (isNumber(setting)) return numberInput(setting);
  return el('input', { type: 'text', autocapitalize: 'off', spellcheck: false });
}
/** What is in an input: null for no answer. */
function answerIn(input, setting) {
  if (setting.choices) return setting.choices.find(choice => String(choice) === input.value) ?? null;
  return isNumber(setting) ? wholeNumber(input) : input.value.trim() || null;
}

/** The input for a setting: { element, input, value() }. `key` is for keyed(), `value` what is known already, and
 * `changed(value)` hears of every change. */
export function openField(setting, { key, value = setting.preset, changed = () => {} }) {
  const input = keyed(key, inputFor(setting));
  // What the driver takes by itself is no answer: the input only hints at it.
  if (value !== setting.preset) input.value = value;
  const answer = () => answerIn(input, setting);
  input.oninput = () => changed(answer());
  // The browser wants to show what is wrong, and cannot in something that is closed.
  input.oninvalid = () => {
    const around = input.closest('details');
    if (around) around.open = true;
  };
  const note = setting.note ? el('small', {}, said(setting.note)) : null;
  return { element: field(labelOf(setting), input, note), input, value: answer };
}
