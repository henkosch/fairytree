/* What the word at the cursor means: the line under the buttons, the card at the
 * mouse, and what can stand where somebody types. The words are in cards.js.
 */
import { el } from '../../ui/dom.js';
import { has, t } from '../../ui/i18n.js';
import { argumentText, cardFor, helperCard, lineFor, signature } from './cards.js';
import { ALL, LED, MATH, NAMES } from './lists.js';
import { progress, remember } from '../../own/works.js';

/** What the code uses already, and the names in it, come before all others. */
const USED = 50;
const WRITTEN = 40;

/** `line` is the element under the buttons. `isLesson()` says whether a step of the tutorial is open: then more
 * words are explained. */
export function openWordHelp({ line, modules, isLesson }) {
  const { source, meaning } = modules;
  let saysNext = false; // whether the line says how to get to the next argument

  function describe(found, text, top) {
    const value = found?.kind === 'setting' ? meaning.defaultsIn(text, top)[found.name] : undefined;
    return { t, has, inLesson: isLesson(), written: found && text.slice(found.from, found.to), value };
  }
  const nothing = () => line.replaceChildren(el('span', {}, t('code.help_here')));
  /** Where one is in the arguments of a function, and what the word there means. */
  function argumentAt(call, word, next) {
    const name = ALL[call.name].args[call.k];
    const self = word
      ? [word.head, ' – ', word.text]
      : [el('code', {}, name === 'colourOf' ? '=>' : name), ' – ', argumentText(call.name, name, t, has)];
    line.replaceChildren(signature(call.name, t, call.k), el('span', {}, ...self), ...next);
  }

  // What there is to choose from while somebody types.
  const textCard = key => el('div', { className: 'card-help' }, el('p', {}, t(key)));
  /** Where there is room beside the list, the chosen one is explained there. */
  const explained = card => (matchMedia('(min-width:700px)').matches ? { info: card } : {});
  const members = (names, type, keyOf) =>
    names.map(name => ({ label: name, type, detail: '', ...explained(() => textCard(keyOf(name))) }));
  function settingsOf(text, top) {
    return Object.entries(meaning.defaultsIn(text, top)).map(([label, detail]) => ({
      label,
      type: 'property',
      detail,
    }));
  }
  function namesIn(text, top) {
    const used = new Set(source.imported(text));
    const own = meaning.ownNames(text, top).filter(name => !NAMES.includes(name));
    const helpers = NAMES.map(name => ({
      label: name,
      type: 'function',
      helper: name,
      boost: used.has(name) ? USED : 0,
      ...explained(() => helperCard(name, { t, has })),
    }));
    return [...helpers, ...own.map(name => ({ label: name, type: 'variable', boost: WRITTEN }))];
  }

  return {
    nothing,
    /** The cursor is somewhere else; this and the next two are for editor.js. */
    cursor(text, top, pos) {
      const found = meaning.meaningAt(text, top, pos);
      const call = meaning.callAt(text, top, pos);
      const word = lineFor(found, describe(found, text, top));
      const next = saysNext && call ? [el('b', {}, t('code.tab_next'))] : [];
      if (!next.length) saysNext = false;
      if (call && found?.name !== call.name) return argumentAt(call, word, next);
      if (word) line.replaceChildren(word.head, el('span', {}, word.text));
      else nothing();
    },
    card(text, top, pos) {
      const found = meaning.meaningAt(text, top, pos);
      const dom = found && cardFor(found, describe(found, text, top));
      return dom && { from: found.from, to: found.to, dom };
    },
    /** After `settings.` the settings, after `Math.` and `place.` what they have, else our functions and the names
     * in the text. `object` is what stands before the dot, or null. */
    complete({ text, top, object }) {
      if (object === null) return namesIn(text, top);
      if (object === 'Math') return members(MATH, 'function', name => `helpers.math.${name}`);
      if (object === 'place') return members(LED, 'property', name => `helpers.words.${name}`);
      return object === meaning.argumentNames(text, top).settings ? settingsOf(text, top) : [];
    },
    /** A helper with so many arguments comes into the code. The first time it is said how one goes on to the next. */
    filling(count) {
      if (count < 2 || progress().tab || matchMedia('(pointer: coarse)').matches) return;
      saysNext = true;
      remember({ tab: true });
    },
  };
}
