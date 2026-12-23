/* What a browser says about a mistake, in plain words. Every browser has words of
 * its own, so the common mistakes are known by theirs; whatever is left is shown as the browser says it. */
import { misfits, numberedPlaces, unsteady } from './fitting.js';
import { NAMES } from './lists.js';
import { argumentNames } from './meaning.js';
import { foreignImport } from './source.js';

/** The common mistakes: the end of the key of its text (code.wrong), and what Chrome, Firefox and Safari say, in
 * this order. */
export const KNOWN = [
  [
    'no_export_named',
    /(?:does not|doesn't) provide an export named:? '?(\w+)|Importing binding name '(\w+)' is not found/,
  ],
  ['unknown', /^(?:Can't find variable: )?([\w$]+)(?: is not defined)?$/],
  [
    'of_nothing',
    /of (?:undefined|null) \(reading '?([^')]*)|can't access property "([^"]+)"|(?:undefined|null) is not an object \(evaluating '(?:[^']*\.)?([^']+)'/,
  ],
  ['no_function', /^(.{1,60}?) is not a function/],
  ['not_a_list', /^(.{1,60}?) is not iterable|(.{1,60}?) is not a function or its return value is not iterable/],
  ['twice', /Identifier '(\w+)' has already|redeclaration of \w+ (\w+)|Cannot declare .*?: '(\w+)'/],
  ['constant', /Assignment to constant variable|invalid assignment to const|Attempted to assign to readonly/],
  [
    'before',
    /Cannot access '(\w+)' before|can't access lexical declaration '(\w+)'|Cannot access uninitialized variable/,
  ],
  ['deep', /Maximum call stack|too much recursion/],
  ['size', /Invalid array length|Array buffer allocation|allocation size overflow|Out of memory/],
  ['end', /Unexpected end of input|expected expression, got end of script|Unexpected end of script|missing } after/],
  ['bracket', /missing \) after|missing \) in|Expected '\)'|Unexpected token '\)'|got '\)'/],
  ['text', /Invalid or unexpected token|unterminated|Unexpected EOF|string literal contains/i],
  [
    'token',
    /Unexpected (?:token|identifier|number|string|keyword|strict mode reserved word) ?'?([^'\s]*)|got '?([^'\s]+)|Unexpected/,
  ],
];
/** What some helpers were called before. */
const NOW = { geo: 'placesOf', lerp3: 'mix', dist3: 'distance', h01: 'chanceOf' };
/** Helpers that there were before, and what helps now: the end of the key of its text (code.instead). */
export const GONE = {
  dot3: 'direction',
  heightOf: 'height',
  hit: 'beat',
  likeFirst: 'places',
  repeat: 'wire',
  spot: 'wire',
  wire: 'wire',
};

/** An argument that cannot be right, as a sentence, with its place: { line, column, said }, or null. `all` are
 * those that were found (fitting.js), `names` what the code calls the settings; the one in `line` comes first. */
export function misfit(all, names, t, line) {
  const one = all.find(m => m.line === line) ?? all[0];
  if (!one) return null;
  const { name, k, need } = one;
  const what = t(`code.needs.${need}`, names);
  return {
    line: one.line,
    column: one.column,
    said: t('code.wrong.misfit', { name, the: /^[aeiou]/i.test(name) ? 'Az' : 'A', n: k + 1, what }),
  };
}
/** A problem (web/shared/answers.js) as one sentence. `loop` is for an endless loop whose line was found; `text` is
 * the code. */
export function explain({ reason, values, message, loop }, t, has, text = message) {
  if (loop) return t('code.wrong.loop');
  // Those begin small, for they also stand after the name of a file.
  if (reason) {
    const said = has(`own.${reason}`) ? t(`own.${reason}`, values) : message;
    return said[0].toUpperCase() + said.slice(1);
  }
  for (const [kind, pattern] of KNOWN) {
    const found = pattern.exec(message);
    if (!found) continue;
    const name = found.slice(1).find(Boolean) ?? '';
    if (kind === 'unknown' && NAMES.includes(name)) return t('code.wrong.not_imported', { name });
    if (kind === 'unknown' && !/defined|variable/.test(message)) continue;
    // A name from inside a helper tells nobody anything.
    if (['of_nothing', 'no_function', 'not_a_list'].includes(kind) && !text.includes(name))
      return t('code.wrong.inside');
    if (kind === 'no_export_named' && Object.hasOwn(NOW, name))
      return t('code.wrong.renamed', { name, now: NOW[name] });
    if (kind === 'no_export_named' && Object.hasOwn(GONE, name))
      return t('code.wrong.gone', { name, instead: t(`code.instead.${GONE[name]}`) });
    return t(`code.wrong.${kind}`, { name });
  }
  return message;
}
/** Whether the mistake is a name that nobody knows, here or in the import line. */
export const isUnknown = ({ message = '' }) =>
  KNOWN.slice(0, 2).some(([, pattern]) => pattern.test(message)) && /defined|variable|export|Importing/.test(message);
/** The helper that is missing in the import line, or null. */
export const missingHelper = ({ message = '' }) => {
  const [, name] = /^(?:Can't find variable: )?(\w+)(?: is not defined)?$/.exec(message) ?? [];
  return NAMES.includes(name) ? name : null;
};

/** A place that is still read by numbers, or an argument that does not fit, as a sentence with its place, or null.
 * The one in `line` comes first. */
function slipIn(text, line, t) {
  const numbered = numberedPlaces(text);
  const { was, now, ...where } = numbered.find(one => one.line === line) ?? numbered[0] ?? {};
  if (was) return { ...where, said: t('code.wrong.numbered', { was, now }) };
  return misfit(misfits(text), argumentNames(text), t, line);
}
function sentenceOf(problem, text, t, has) {
  if (problem.foreign) return t('code.wrong.no_such_file');
  if (problem.flashing) return t('code.flashes');
  if (problem.library) return t('code.wrong.no_sandbox');
  return explain(problem, t, has, text);
}
/** What is wrong with a text, for whoever wrote it: { line, column, said, fix }; `line` may be missing, and `fix`
 * is the helper to import. `t` and `has` are the page's (ui/i18n.js). */
export function troubleOf(problem, text, t, has) {
  // Browsers say in many ways that a file cannot be imported, and none says where.
  const foreign = !problem.line && !problem.reason && foreignImport(text);
  if (foreign) return { line: foreign, said: sentenceOf({ foreign: true }, text, t, has), fix: null };
  // An argument that does not fit explains more than what the helper stumbled over because of it.
  const isClear = problem.flashing || problem.library || problem.loop || isUnknown(problem);
  const slip = isClear ? null : slipIn(text, problem.line, t);
  const { line, column } = slip ?? problem;
  return { line, column, said: slip?.said ?? sentenceOf(problem, text, t, has), fix: missingHelper(problem) };
}
/** What is to be said about a program that runs, but will not do what its writer expects; null if nothing. */
export function doubtAbout(text, t) {
  // Every string would show something else.
  const chance = unsteady(text);
  if (chance)
    return { line: chance.line, column: 1, said: t(chance.clock ? 'code.wrong.clock' : 'code.wrong.random', chance) };
  return slipIn(text, undefined, t);
}
