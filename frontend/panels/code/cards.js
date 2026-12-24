/* The small cards that say what a word in the code means: at the mouse, in the
 * line under the editor, beside the suggestions, in the list of functions and
 * in the tutorial. All from one list (lists.js) and its words (locales, helpers.js). */
import { el } from '../../ui/dom.js';
import { ALL, CALLBACKS } from './lists.js';

/** An argument as it is written in a signature: for a function, what it gets and gives; for an object, what it
 * holds. */
function written(name, arg, t) {
  if (arg === 'colourOf') return `(${CALLBACKS[name].join(', ')}) => ${t('helpers.rgb')}`;
  return arg === 'events' ? `{ ${ALL[name].fields.join(', ')} }` : arg;
}
export const argumentText = (name, arg, t, has) =>
  t(has(`helpers.helpers.${name}.args.${arg}`) ? `helpers.helpers.${name}.args.${arg}` : `helpers.args.${arg}`);
/** glow(picture, places, point ...); argument number `k` stands out. */
export function signature(name, t, k = -1) {
  const { args } = ALL[name];
  return el(
    'code',
    {},
    name,
    ...(args
      ? [
          '(',
          ...args.flatMap((arg, n) => [
            ...(n ? [', '] : []),
            n === k ? el('b', {}, written(name, arg, t)) : written(name, arg, t),
          ]),
          ')',
        ]
      : []),
  );
}
/** The key of a word's meaning: a dot would lead deeper into the texts. */
const keyOf = name => (name === '...' ? 'spread' : name);
/** What a word means, as one sentence; null if nobody says. `inLesson` knows those of the tutorial, too. */
export function sentenceFor(name, t, has, inLesson = false) {
  for (const key of [
    ...(inLesson ? [`helpers.lesson.${name}`] : []),
    `helpers.helpers.${name}.text`,
    `helpers.words.${keyOf(name)}`,
    ...(name.startsWith('Math.') ? [`helpers.math.${name.slice(5)}`] : []),
    ...(name.startsWith('sound.') ? [`helpers.${name}`] : []),
  ])
    if (has(key)) return t(key);
  return null;
}
/** What stands at a place (meaning.js) as { head, text }, both ready to be shown, or null. */
export function lineFor(found, { t, has, written: asWritten, value, inLesson }) {
  if (!found) return null;
  if (found.kind === 'helper')
    return { head: signature(found.name, t), text: sentenceFor(found.name, t, has, inLesson) };
  const whole = { math: 'Math.', sound: 'sound.' }[found.kind];
  const code = el('code', {}, whole ? whole + found.name : asWritten);
  if (found.kind === 'setting') {
    const [, ending] = /_(s|leds)$/.exec(found.name) ?? [];
    const own = inLesson && has(`helpers.lesson.${found.name}`);
    return {
      head: el('span', {}, code, ...(value === undefined ? [] : [' ', t('helpers.now', { value })])),
      text: own
        ? t(`helpers.lesson.${found.name}`)
        : [t('helpers.setting'), ...(ending ? [t(`helpers.endings.${ending}`)] : [])].join(' '),
    };
  }
  const text = sentenceFor((whole ?? '') + found.name, t, has, inLesson);
  return text && { head: code, text };
}
/** All there is to say about a helper. */
export function helperCard(name, { t, has, example = true }) {
  const { args = [], fields, example: code } = ALL[name];
  const gives = `helpers.helpers.${name}.gives`;
  return el(
    'div',
    { className: 'card-help' },
    signature(name, t),
    el('p', {}, sentenceFor(name, t, has)),
    ...(args.length
      ? [
          el(
            'dl',
            {},
            ...args
              .flatMap(arg => (arg === 'events' ? fields : [arg]))
              .flatMap(arg => [
                el('dt', {}, arg === 'colourOf' ? '=>' : arg),
                el('dd', {}, argumentText(name, arg, t, has)),
              ]),
          ),
        ]
      : []),
    ...(has(gives) ? [el('p', { className: 'note' }, t('helpers.gives', { what: t(gives) }))] : []),
    ...(example ? [el('pre', {}, code)] : []),
  );
}
/** The card at the mouse. */
export function cardFor(found, how) {
  if (found?.kind === 'helper') return helperCard(found.name, how);
  const line = lineFor(found, how);
  return line && el('div', { className: 'card-help' }, line.head, el('p', {}, line.text));
}
