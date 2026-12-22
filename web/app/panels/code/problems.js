/* What a browser says about a mistake, in plain words. Every browser has words of
 * its own, so the common mistakes are known by theirs; whatever is left is shown as the browser says it. */
import { HELPERS, nameOf } from './lists.js';

const NAMES = Object.values(HELPERS).flat().map(nameOf);
// Chrome, Firefox and Safari, in this order.
const KNOWN = [
  ['no_export_named', /(?:does not|doesn't) provide an export named:? '?(\w+)|Importing binding name '(\w+)' is not found/],
  ['unknown', /^(?:Can't find variable: )?([\w$]+)(?: is not defined)?$/],
  ['of_nothing', /of (?:undefined|null) \(reading '?([^')]*)|can't access property "([^"]+)"|(?:undefined|null) is not an object \(evaluating '(?:[^']*\.)?([^']+)'/],
  ['no_function', /^(.{1,60}?) is not a function/],
  ['not_a_list', /^(.{1,60}?) is not iterable|(.{1,60}?) is not a function or its return value is not iterable/],
  ['twice', /Identifier '(\w+)' has already|redeclaration of \w+ (\w+)|Cannot declare .*?: '(\w+)'/],
  ['constant', /Assignment to constant variable|invalid assignment to const|Attempted to assign to readonly/],
  ['before', /Cannot access '(\w+)' before|can't access lexical declaration '(\w+)'|Cannot access uninitialized variable/],
  ['deep', /Maximum call stack|too much recursion/],
  ['size', /Invalid array length|Array buffer allocation|allocation size overflow|Out of memory/],
  ['end', /Unexpected end of input|expected expression, got end of script|Unexpected end of script|missing } after/],
  ['bracket', /missing \) after|missing \) in|Expected '\)'|Unexpected token '\)'|got '\)'/],
  ['text', /Invalid or unexpected token|unterminated|Unexpected EOF|string literal contains/i],
  ['token', /Unexpected (?:token|identifier|number|string|keyword|strict mode reserved word) ?'?([^'\s]*)|got '?([^'\s]+)|Unexpected/],
];

/** A problem (sandbox/answers.js) as one sentence. `loop` is for an endless loop whose line was found. */
export function explain({ reason, values, message, loop }, t, has) {
  if (loop) return t('code.wrong.loop');
  // Those begin small, for they also stand after the name of a file.
  if (reason) { const said = has(`own.${reason}`) ? t(`own.${reason}`, values) : message; return said[0].toUpperCase() + said.slice(1); }
  for (const [kind, pattern] of KNOWN) {
    const found = pattern.exec(message);
    if (!found) continue;
    const name = found.slice(1).find(Boolean) ?? '';
    if (kind === 'unknown' && NAMES.includes(name)) return t('code.wrong.not_imported', { name });
    if (kind === 'unknown' && !/defined|variable/.test(message)) continue;
    return t(`code.wrong.${kind}`, { name });
  }
  return message;
}
/** The helper that is missing in the import line, or null. */
export const missingHelper = ({ message = '' }) => { const [, name] = /^(?:Can't find variable: )?(\w+)(?: is not defined)?$/.exec(message) ?? []; return NAMES.includes(name) ? name : null; };
