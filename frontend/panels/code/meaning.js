/* What stands where in the text of an effect: for the cards at the cursor, the
 * suggestions and the tutorial. `top` is the tree the editor's parser made of the text.
 */
import { ALL, CALLBACKS, LED, MATH, SOUND, WORDS } from './lists.js';
import { children, parse, textOf } from './syntax.js';

const NAMES = ['VariableName', 'VariableDefinition'];
export const FUNCTIONS = [
  'ArrowFunction',
  'MethodDeclaration',
  'FunctionDeclaration',
  'FunctionExpression',
  'Property',
];

/** The names of a function's arguments, in order: [node]. One that is taken apart at once, like [x, y], keeps its
 * place. */
export function paramsOf(node) {
  const list = node.getChild('ParamList');
  return list ? children(list).filter((n, k, all) => ['(', ','].includes(all[k - 1]?.name) && n.name !== ')') : [];
}
/** What calls a function: 'colors' for that of the effect, 'paintBy' for one that is given to it, or null. */
function callerOf(text, node) {
  if (['MethodDeclaration', 'Property'].includes(node.name))
    return textOf(text, node.getChild('PropertyDefinition') ?? node);
  if (node.parent?.name === 'Property') return callerOf(text, node.parent);
  const call = node.parent?.name === 'ArgList' ? node.parent.parent : null;
  const called = call?.firstChild;
  if (!called) return null;
  return called.name === 'MemberExpression'
    ? textOf(text, called.getChild('PropertyName') ?? called)
    : textOf(text, called);
}
/** Which argument a name is, in our words: whatever it is called there, the first one of colors() is `time`. */
export function argumentAt(text, node) {
  const name = textOf(text, node);
  for (let up = node.parent; up; up = up.parent) {
    if (!FUNCTIONS.includes(up.name)) continue;
    const k = paramsOf(up).findIndex(p => textOf(text, p) === name);
    if (k >= 0)
      return (
        CALLBACKS[callerOf(text, up)]?.[k] ??
        { t: 'time', p: 'settings', time: 'time', settings: 'settings', sound: 'sound' }[name] ??
        null
      );
  }
  return null;
}
/** The values in `defaults`, as they are written: { name: text }. */
export function defaultsIn(text, top = parse(text)) {
  const out = {};
  top.cursor().iterate(node => {
    if (node.name !== 'Property' || textOf(text, node.node.getChild('PropertyDefinition') ?? node.node) !== 'defaults')
      return;
    const {
      node: { lastChild: value },
    } = node;
    const object = value.name === 'VariableName' ? objectNamed(text, top, textOf(text, value)) : value;
    for (const p of object?.getChildren('Property') ?? [])
      if (p.lastChild && p.firstChild !== p.lastChild)
        out[textOf(text, p.firstChild).replace(/^['"]|['"]$/g, '')] = textOf(text, p.lastChild);
    return false;
  });
  return out;
}
function objectNamed(text, top, name) {
  for (const declaration of top.getChildren('VariableDeclaration'))
    for (const d of declaration.getChildren('VariableDefinition'))
      if (textOf(text, d) === name) return declaration.getChild('ObjectExpression');
  return null;
}

/** What the word at a place is: { from, to, name, kind }, or null. `kind` is 'helper',
 * 'word' (one of WORDS, `name` is ours), 'math', 'sound' (one of SOUND), 'setting' or 'other'. */
export function meaningAt(text, top, pos) {
  // At the end of a word its beginning is meant.
  for (const side of [1, -1]) {
    const node = top.resolveInner(pos, side);
    const found = node && meaningOf(text, node);
    if (found && found.from <= pos && found.to >= pos) return found;
  }
  return null;
}
function meaningOf(text, node) {
  const { from, to } = node;
  const name = textOf(text, node);
  const is = (kind, called = name) => ({ from, to, name: called, kind });
  if (node.name === 'Arrow') return is('word', '=>');
  if (node.name === 'Spread') return is('word', '...');
  if (node.name === 'ArithOp' && WORDS.includes(name)) return is('word');
  if (['export', 'default'].includes(node.name) && node.parent?.name === 'ExportDeclaration')
    return is('word', 'export default');
  if (['import', 'const', 'let', 'return', 'if', 'for'].includes(node.name)) return is('word');
  if (node.name === 'PropertyName') {
    const object = node.parent.firstChild;
    if (textOf(text, object) === 'Math') return is(MATH.includes(name) ? 'math' : 'other');
    if (NAMES.includes(object.name) && argumentAt(text, object) === 'settings')
      return name === 'string' ? is('word') : is('setting');
    if (SOUND.includes(name) && NAMES.includes(object.name) && argumentAt(text, object) === 'sound') return is('sound');
    if (LED.includes(name) && NAMES.includes(object.name) && argumentAt(text, object) === 'place') return is('word');
    return is(['map', 'push', 'slice'].includes(name) ? 'word' : 'other');
  }
  // Where a setting gets its value.
  const around = node.parent?.parent?.parent;
  if (
    node.name === 'PropertyDefinition' &&
    around?.name === 'Property' &&
    textOf(text, around.firstChild) === 'defaults'
  )
    return is('setting');
  if (node.name === 'PropertyDefinition')
    return is(['colors', 'defaults', 'title', 'story', 'mood', 'sound'].includes(name) ? 'word' : 'other');
  if (!NAMES.includes(node.name) || name === 'Math') return null;
  const argument = argumentAt(text, node);
  if (argument) return is('word', argument);
  return is(Object.hasOwn(ALL, name) ? 'helper' : 'other');
}

/** The call of a helper the cursor is in: { name, k }, k being the argument; or null. */
export function callAt(text, top, pos) {
  for (let node = top.resolveInner(pos, -1); node; node = node.parent) {
    if (['ArrowFunction', 'FunctionExpression', 'Block'].includes(node.name) && node.from < pos && node.to >= pos)
      return null;
    if (node.name !== 'ArgList' || pos <= node.from || (textOf(text, node).endsWith(')') && pos >= node.to)) continue;
    const called = node.parent.firstChild;
    const name = textOf(text, called);
    if (called.name !== 'VariableName' || !ALL[name]?.args) continue;
    return {
      name,
      k: Math.min(ALL[name].args.length - 1, children(node).filter(n => n.name === ',' && n.to <= pos).length),
    };
  }
  return null;
}
/** Where the cursor is in the object that recent() and happenings() take: { helper, name, isName, given }; or null.
 * `name` is the entry it is in, `isName` whether it is before its colon, `given` the names that stand there. */
export function fieldAt(text, top, pos) {
  const call = callAt(text, top, pos);
  if (!call || ALL[call.name].args[call.k] !== 'events') return null;
  let entry = null;
  let node = top.resolveInner(pos, -1);
  while (node && !(node.name === 'ObjectExpression' && node.parent.name === 'ArgList')) {
    if (node.name === 'Property') entry = node;
    node = node.parent;
  }
  if (!node || pos <= node.from) return null;
  const isName = /[{,]\s*[\w$]*$/.test(text.slice(node.from, pos));
  const nameOf = one => textOf(text, one.firstChild);
  return { helper: call.name, name: entry && nameOf(entry), isName, given: node.getChildren('Property').map(nameOf) };
}
// ----------------------------------------------------------------- names
/** What colors(time, settings, sound) calls its arguments here: { time, settings, sound }. */
export function argumentNames(text, top = parse(text)) {
  const out = { time: 'time', settings: 'settings', sound: 'sound' };
  top.cursor().iterate(node => {
    if (!['MethodDeclaration', 'Property'].includes(node.name) || callerOf(text, node.node) !== 'colors') return;
    const own = node.node.getChild('ParamList') ? node.node : node.node.lastChild;
    const [time, settings, sound] = paramsOf(own).map(p => textOf(text, p));
    Object.assign(out, time && { time }, settings && { settings }, sound && { sound });
    return false;
  });
  return out;
}
/** Every name the text gives to something. What it imports is not its own. */
export function ownNames(text, top = parse(text)) {
  const names = new Set();
  top.cursor().iterate(node => {
    if (node.name === 'ImportDeclaration') return false;
    if (node.name === 'VariableDefinition') names.add(textOf(text, node));
  });
  return [...names];
}
/** The colours written as three numbers: [{ from, to, colour }], between two places. */
export function coloursIn(text, top, from = 0, to = text.length) {
  const out = [];
  top.cursor().iterate(node => {
    if (node.to < from || node.from > to) return false;
    if (node.name !== 'ArrayExpression') return;
    const numbers = children(node.node).filter(n => !['[', ']', ','].includes(n.name));
    const colour = numbers.map(n => Number(textOf(text, n)));
    if (
      numbers.length === 3 &&
      numbers.every(n => n.name === 'Number') &&
      colour.every(v => Number.isInteger(v) && v <= 255)
    )
      out.push({ from: node.from, to: node.to, colour });
  });
  return out;
}

// ---------------------------------------------------------------- the tutorial
/** Every word of a program that needs a meaning, in the order in which they come. */
export function wordsOf(text, top = parse(text)) {
  const out = new Set();
  const leave = ['en', 'hu', 'length'];
  top.cursor().iterate(node => {
    if (node.name === 'export') return void out.add('export default');
    const found = meaningOf(text, node.node);
    if (found && found.name !== 'default' && !leave.includes(found.name))
      out.add(({ math: 'Math.', sound: 'sound.' }[found.kind] ?? '') + found.name);
  });
  return [...out];
}
