/* What stands where in the text of an effect: for the cards at the cursor, the
 * suggestions and the tutorial. `top` is the tree the editor's parser made of the text.
 */
import { javascriptLanguage } from '../../../vendor/codemirror/codemirror.js';
import { ALL, CALLBACKS, MATH, WORDS } from './lists.js';

export const parse = text => javascriptLanguage.parser.parse(text).topNode;
const children = node => { const out = []; for (let c = node?.firstChild; c; c = c.nextSibling) out.push(c); return out; };
const textOf = (text, node) => text.slice(node.from, node.to);
const NAMES = ['VariableName', 'VariableDefinition'], FUNCTIONS = ['ArrowFunction', 'MethodDeclaration', 'FunctionDeclaration', 'FunctionExpression', 'Property'];

/** The names of a function's arguments, in order: [node]. */
function paramsOf(node) {
  const list = node.getChild('ParamList');
  return list ? children(list).filter(n => n.name === 'VariableDefinition') : [];
}
/** What calls a function: 'colors' for that of the effect, 'paintBy' for one that is given to it, or null. */
function callerOf(text, node) {
  if (['MethodDeclaration', 'Property'].includes(node.name)) return textOf(text, node.getChild('PropertyDefinition') ?? node);
  if (node.parent?.name === 'Property') return callerOf(text, node.parent);
  const call = node.parent?.name === 'ArgList' ? node.parent.parent : null, called = call?.firstChild;
  if (!called) return null;
  return called.name === 'MemberExpression' ? textOf(text, called.getChild('PropertyName') ?? called) : textOf(text, called);
}
/** Which argument a name is, in our words: whatever it is called there, the first one of colors() is `time`. */
function argumentAt(text, node) {
  const name = textOf(text, node);
  for (let up = node.parent; up; up = up.parent) {
    if (!FUNCTIONS.includes(up.name)) continue;
    const k = paramsOf(up).findIndex(p => textOf(text, p) === name);
    if (k >= 0) return CALLBACKS[callerOf(text, up)]?.[k] ?? { t: 'time', p: 'settings', time: 'time', settings: 'settings' }[name] ?? null;
  }
  return null;
}
/** The values in `defaults`, as they are written: { name: text }. */
export function defaultsIn(text, top = parse(text)) {
  const out = {};
  top.cursor().iterate(node => {
    if (node.name !== 'Property' || textOf(text, node.node.getChild('PropertyDefinition') ?? node.node) !== 'defaults') return;
    const { node: { lastChild: value } } = node, object = value.name === 'VariableName' ? objectNamed(text, top, textOf(text, value)) : value;
    for (const p of object?.getChildren('Property') ?? []) if (p.lastChild && p.firstChild !== p.lastChild) out[textOf(text, p.firstChild).replace(/^['"]|['"]$/g, '')] = textOf(text, p.lastChild);
    return false;
  });
  return out;
}
function objectNamed(text, top, name) {
  for (const declaration of top.getChildren('VariableDeclaration')) for (const d of declaration.getChildren('VariableDefinition')) if (textOf(text, d) === name) return declaration.getChild('ObjectExpression');
  return null;
}

/** What the word at a place is: { from, to, name, kind }, or null. `kind` is 'helper',
 * 'word' (one of WORDS, `name` is ours), 'math', 'setting' or 'other'. */
export function meaningAt(text, top, pos) {
  // At the end of a word its beginning is meant.
  for (const side of [1, -1]) {
    const node = top.resolveInner(pos, side), found = node && meaningOf(text, node);
    if (found && found.from <= pos && found.to >= pos) return found;
  }
  return null;
}
function meaningOf(text, node) {
  const { from, to } = node, name = textOf(text, node), is = (kind, called = name) => ({ from, to, name: called, kind });
  if (node.name === 'Arrow') return is('word', '=>');
  if (node.name === 'Spread') return is('word', '...');
  if (node.name === 'ArithOp' && WORDS.includes(name)) return is('word');
  if (['export', 'default'].includes(node.name) && node.parent?.name === 'ExportDeclaration') return is('word', 'export default');
  if (['import', 'const'].includes(node.name)) return is('word');
  if (node.name === 'PropertyName') {
    const object = node.parent.firstChild;
    if (textOf(text, object) === 'Math') return is(MATH.includes(name) ? 'math' : 'other');
    if (NAMES.includes(object.name) && argumentAt(text, object) === 'settings') return name === 'string' ? is('word') : is('setting');
    return is(['map', 'push', 'slice'].includes(name) ? 'word' : 'other');
  }
  // Where a setting gets its value.
  const around = node.parent?.parent?.parent;
  if (node.name === 'PropertyDefinition' && around?.name === 'Property' && textOf(text, around.firstChild) === 'defaults') return is('setting');
  if (node.name === 'PropertyDefinition') return is(['colors', 'defaults', 'title', 'story', 'mood'].includes(name) ? 'word' : 'other');
  if (!NAMES.includes(node.name) || name === 'Math') return null;
  const argument = argumentAt(text, node);
  if (argument) return is('word', argument);
  return is(Object.hasOwn(ALL, name) ? 'helper' : 'other');
}

/** The call of a helper the cursor is in: { name, k }, k being the argument; or null. */
export function callAt(text, top, pos) {
  for (let node = top.resolveInner(pos, -1); node; node = node.parent) {
    if (['ArrowFunction', 'FunctionExpression', 'Block'].includes(node.name) && node.from < pos && node.to >= pos) return null;
    if (node.name !== 'ArgList' || pos <= node.from || (textOf(text, node).endsWith(')') && pos >= node.to)) continue;
    const called = node.parent.firstChild, name = textOf(text, called);
    if (called.name !== 'VariableName' || !ALL[name]?.args) continue;
    return { name, k: Math.min(ALL[name].args.length - 1, children(node).filter(n => n.name === ',' && n.to <= pos).length) };
  }
  return null;
}
/** What colors(time, settings) calls its two arguments here: { time, settings }. */
export function argumentNames(text, top = parse(text)) {
  const out = { time: 'time', settings: 'settings' };
  top.cursor().iterate(node => {
    if (!['MethodDeclaration', 'Property'].includes(node.name) || callerOf(text, node.node) !== 'colors') return;
    const own = node.name === 'Property' ? node.node.lastChild : node.node, [time, settings] = paramsOf(own).map(p => textOf(text, p));
    Object.assign(out, time && { time }, settings && { settings });
    return false;
  });
  return out;
}
/** Every name the text gives to something. */
export function ownNames(text, top = parse(text)) {
  const names = new Set();
  top.cursor().iterate(node => { if (node.name === 'VariableDefinition') names.add(textOf(text, node)); });
  return [...names];
}
/** The colours written as three numbers: [{ from, to, colour }], between two places. */
export function coloursIn(text, top, from = 0, to = text.length) {
  const out = [];
  top.cursor().iterate(node => {
    if (node.to < from || node.from > to) return false;
    if (node.name !== 'ArrayExpression') return;
    const numbers = children(node.node).filter(n => !['[', ']', ','].includes(n.name)), colour = numbers.map(n => Number(textOf(text, n)));
    if (numbers.length === 3 && numbers.every(n => n.name === 'Number') && colour.every(v => Number.isInteger(v) && v <= 255)) out.push({ from: node.from, to: node.to, colour });
  });
  return out;
}

// ---------------------------------------------------------------- the tutorial
/** Every word of a program that needs a meaning, in the order in which they come. */
export function wordsOf(text, top = parse(text)) {
  const out = new Set(), leave = ['en', 'hu', 'length'];
  top.cursor().iterate(node => {
    if (node.name === 'export') return void out.add('export default');
    const found = meaningOf(text, node.node);
    if (found && found.name !== 'default' && !leave.includes(found.name)) out.add(found.kind === 'math' ? 'Math.' + found.name : found.name);
  });
  return [...out];
}
/** The lines of a text, from 1, that an earlier one does not have. Comments and imports do not count. */
export function newLines(before, after) {
  const plain = s => s.split('\n').map(line => line.replace(/\s*\/\/ .*$|^import .*$/, '').trim()), a = plain(before), b = plain(after), same = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) for (let k = b.length - 1; k >= 0; k--) same[i][k] = a[i] === b[k] ? same[i + 1][k + 1] + 1 : Math.max(same[i + 1][k], same[i][k + 1]);
  const out = [];
  for (let i = 0, k = 0; k < b.length;) {
    if (i < a.length && a[i] === b[k]) { i++; k++; } else if (i < a.length && same[i + 1][k] >= same[i][k + 1]) i++; else { if (b[k]) out.push(k + 1); k++; }
  }
  return out;
}

// ----------------------------------------------------- comments in other languages
/** The comments of a text, each as one sentence: [{ from, to, said, indent, kind }]. Lines that follow each other belong together. */
export function commentsOf(text, top = parse(text)) {
  const out = [];
  top.cursor().iterate(({ name, from, to }) => {
    if (name !== 'LineComment' && name !== 'BlockComment') return;
    const start = text.lastIndexOf('\n', from - 1) + 1, indent = text.slice(start, from), alone = !indent.trim(), last = out.at(-1);
    const said = text.slice(from, to).replace(/^\/\*\*?|\*\/$/g, '').replace(/^\s*(\/\/|\*(?!\/))/gm, '').replace(/\s+/g, ' ').trim();
    if (name === 'LineComment' && alone && last?.kind === 'lines' && last.indent === indent && text.slice(last.to, start).trim() === '' && !text.slice(last.to, start).slice(1).includes('\n')) { last.to = to; last.said += ' ' + said; return; }
    out.push({ from, to, said, indent: alone ? indent : '', kind: name === 'BlockComment' ? 'block' : alone ? 'lines' : 'beside' });
  });
  return out;
}
const WIDTH = 78;
function wrapped(words, width) {
  const lines = [''];
  for (const word of words.split(' ')) { if (lines.at(-1) && lines.at(-1).length + word.length >= width) lines.push(''); lines[lines.length - 1] += (lines.at(-1) ? ' ' : '') + word; }
  return lines;
}
/** The text with its comments in another language: `sentences` has them by the English ones. */
export function translated(text, sentences) {
  let out = text;
  for (const { from, to, said, indent, kind } of commentsOf(text).reverse()) {
    if (!Object.hasOwn(sentences, said)) continue;
    const lines = kind === 'beside' ? [sentences[said]] : wrapped(sentences[said], WIDTH - indent.length);
    out = out.slice(0, from) + (kind === 'block' ? `/** ${lines.join(`\n${indent} * `)} */` : lines.map(l => '// ' + l).join('\n' + indent)) + out.slice(to);
  }
  return out;
}
