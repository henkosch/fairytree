/* What stands where in the text of an effect: for the cards at the cursor, the
 * suggestions and the tutorial. `top` is the tree the editor's parser made of the text.
 */
import { javascriptLanguage } from '../../../vendor/codemirror/codemirror.js';
import { ALL, CALLBACKS, GIVES, LED, MATH, OPTIONAL, WORDS, needOf } from './lists.js';

export const parse = text => javascriptLanguage.parser.parse(text).topNode;
const children = node => {
  const out = [];
  for (let c = node?.firstChild; c; c = c.nextSibling) out.push(c);
  return out;
};
const textOf = (text, node) => text.slice(node.from, node.to);
const NAMES = ['VariableName', 'VariableDefinition'];
const FUNCTIONS = ['ArrowFunction', 'MethodDeclaration', 'FunctionDeclaration', 'FunctionExpression', 'Property'];

/** The names of a function's arguments, in order: [node]. One that is taken apart at once, like [x, y], keeps its
 * place. */
function paramsOf(node) {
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
function argumentAt(text, node) {
  const name = textOf(text, node);
  for (let up = node.parent; up; up = up.parent) {
    if (!FUNCTIONS.includes(up.name)) continue;
    const k = paramsOf(up).findIndex(p => textOf(text, p) === name);
    if (k >= 0)
      return (
        CALLBACKS[callerOf(text, up)]?.[k] ??
        { t: 'time', p: 'settings', time: 'time', settings: 'settings' }[name] ??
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
 * 'word' (one of WORDS, `name` is ours), 'math', 'setting' or 'other'. */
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
    return is(['colors', 'defaults', 'title', 'story', 'mood'].includes(name) ? 'word' : 'other');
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
// ------------------------------------------- what does not fit in the calls of helpers
const FITS = {
  settings: ['settings', 'object'],
  function: ['function'],
  colour: ['colour', 'three'],
  point: ['point', 'place', 'object'],
  place: ['point', 'place', 'object'],
  picture: ['picture', 'list'],
  places: ['places', 'list'],
  chance: ['object'],
  events: ['object'],
  list: ['list', 'three', 'places', 'picture'],
  number: ['number'],
};
const parts = node =>
  children(node).filter(n => !['(', ')', '[', ']', ',', 'LineComment', 'BlockComment'].includes(n.name));
/** What some expressions are, whatever stands in them. */
const SURE = {
  Number: 'number',
  String: 'text',
  TemplateString: 'text',
  ArrowFunction: 'function',
  FunctionExpression: 'function',
  ObjectExpression: 'object',
};
const DEEPEST = 5; // a name may stand for an expression with another name in it, and so on
/** What an expression is for sure: 'number', 'colour', 'function' ..., or null if one would have to run it. */
function kindOf(text, top, node, depth = 0) {
  if (!node) return 'nothing';
  if (SURE[node.name]) return SURE[node.name];
  if (depth > DEEPEST) return null;
  switch (node.name) {
    case 'ParenthesizedExpression':
      return kindOf(text, top, parts(node)[0], depth + 1);
    case 'BinaryExpression':
      return isSum(text, node) ? 'number' : null;
    case 'ArrayExpression':
      return kindOfList(parts(node));
    case 'CallExpression':
      return kindOfAnswer(text, top, textOf(text, node.firstChild));
    case 'MemberExpression':
      return kindOfMember(text, top, node);
    case 'VariableName':
      return kindOfName(text, top, node, depth);
    default:
      return null;
  }
}
/** Whether something is worked out, and no text put together. */
const isSum = (text, node) => children(node).some(n => n.name === 'ArithOp') && !/['"`]/.test(textOf(text, node));
function kindOfList(items) {
  if (items.some(n => n.name === 'Spread')) return null;
  return items.length === 3 && !items.some(n => n.name === 'ArrayExpression') ? 'three' : 'list';
}
/** What a function gives. */
function kindOfAnswer(text, top, called) {
  if (called.startsWith('Math.')) return 'number';
  const isHelper = ALL[called]?.args && !ownNames(text, top).includes(called);
  return isHelper ? (GIVES[called] ?? 'number') : null;
}
/** Of what stands behind a dot only the settings are known, by their usual values. */
function kindOfMember(text, top, node) {
  if (argumentAt(text, node.firstChild) !== 'settings') return null;
  const name = textOf(text, node).slice(textOf(text, node.firstChild).length + 1);
  const value = defaultsIn(text, top)[name] ?? '';
  if (/^-?[\d.]+$/.test(value)) return 'number';
  return /^\[[^[\]]*\]$/.test(value) && value.split(',').length === 3 ? 'three' : null;
}
function kindOfName(text, top, node, depth) {
  const argument = argumentAt(text, node);
  // What a list gives to a function need not be a light.
  if (argument === 'place') return null;
  if (argument) return argument === 'settings' ? 'settings' : 'number';
  const name = textOf(text, node);
  const named = [];
  top.cursor().iterate(n => {
    if (n.name === 'ImportDeclaration') return false;
    if (n.name === 'VariableDefinition' && textOf(text, n) === name) named.push(n.node);
  });
  if (!named.length) return kindOfHelper(name);
  const [{ nextSibling: sign }] = named;
  return named.length === 1 && sign?.name === 'Equals' ? kindOf(text, top, sign.nextSibling, depth + 1) : null;
}
/** One of ours by its name alone, without being called. */
function kindOfHelper(name) {
  if (!Object.hasOwn(ALL, name)) return null;
  return ALL[name].args ? 'function' : (GIVES[name] ?? 'number');
}
/** Whether a function gives something back: { answer: kind }, or { answer: 'nothing' } if there is no `return` in
 * it. */
function answerOf(text, top, node) {
  const body = node.lastChild;
  if (body.name !== 'Block') return kindOf(text, top, body);
  let returns = false;
  body.cursor().iterate(n => {
    if (FUNCTIONS.includes(n.name)) return false;
    if (n.name === 'ReturnStatement') returns = true;
  });
  return returns ? null : 'nothing';
}
/** The arguments of helpers that cannot be right: [{ name, k, need, line, column }]; `need` is 'answer' or 'return'
 * if the function there gives the wrong thing, or none. Only what is certain without running the code. */
export function misfits(text, top = parse(text)) {
  const out = [];
  const own = ownNames(text, top);
  let broken = false;
  top.cursor().iterate(node => {
    if (node.type.isError) broken = true;
    if (node.name !== 'CallExpression') return;
    const name = textOf(text, node.node.firstChild);
    const args = ALL[name]?.args;
    if (!args || own.includes(name)) return;
    const given = parts(node.node.lastChild);
    const before = text.slice(0, node.from).split('\n');
    const least = args.length - (OPTIONAL[name] ?? 0);
    if (given.some(n => n.name === 'Spread')) return;
    const k = args.findIndex((arg, i) => {
      const kind = kindOf(text, top, given[i]);
      return (given[i] || i < least) && kind && !FITS[needOf(name, arg)].includes(kind);
    });
    const found = { name, k, line: before.length, column: before.at(-1).length + 1 };
    if (k >= 0) return void out.push({ ...found, need: needOf(name, args[k]) });
    const asked = args.indexOf('colourOf');
    const answer = asked < 0 || given[asked].name !== 'ArrowFunction' ? null : answerOf(text, top, given[asked]);
    if (answer && !FITS.colour.includes(answer))
      out.push({
        ...found,
        k: asked,
        need: answer === 'nothing' && given[asked].lastChild.name === 'Block' ? 'return' : 'answer',
      });
  });
  return broken ? [] : out;
}
/** Whether something stands after a `return`, where nobody ever comes. */
export function afterReturn(text, top = parse(text)) {
  let found = false;
  top.cursor().iterate(node => {
    if (node.name === 'ReturnStatement' && node.node.parent.name === 'Block') {
      let next = node.node.nextSibling;
      while (next && /Comment|}/.test(next.name)) next = next.nextSibling;
      if (next) found = true;
    }
  });
  return found;
}

/** What the numbers in a place and in a point meant before they had names. */
const POINT = ['x', 'y', 'z'];
const METHODS = ['map', 'forEach', 'filter', 'find', 'some', 'every'];
/** Whether a function gets places one after the other: that of paintBy() or byNight(), or placesOf(...).map(). */
function getsPlaces(text, top, node, k) {
  const call = node.parent?.name === 'ArgList' ? node.parent.parent.firstChild : null;
  if (!call) return false;
  if (call.name !== 'MemberExpression') return CALLBACKS[textOf(text, call)]?.[k] === 'place';
  const method = textOf(text, call.getChild('PropertyName') ?? call);
  return k === 0 && METHODS.includes(method) && kindOf(text, top, call.firstChild) === 'places';
}
/** The names of what stands under a number in this variable, or null if it is neither a place nor a point. */
function partsOf(text, top, node) {
  const name = textOf(text, node);
  if (kindOf(text, top, node) === 'point') return POINT;
  for (let up = node.parent; up; up = up.parent) {
    if (!FUNCTIONS.includes(up.name)) continue;
    const k = paramsOf(up).findIndex(one => textOf(text, one) === name);
    if (k >= 0) return name === 'place' || getsPlaces(text, top, up, k) ? LED : null;
  }
  return null;
}
/** The places that are still read as lists, as they were before their parts had names: [{ line, column, was, now }],
 * `place[4]` and `place.z`. */
export function numberedPlaces(text, top = parse(text)) {
  const out = [];
  const add = (node, now) => {
    const before = text.slice(0, node.from).split('\n');
    out.push({ line: before.length, column: before.at(-1).length + 1, was: textOf(text, node), now });
  };
  top.cursor().iterate(({ name, node }) => {
    if (name === 'MemberExpression' && node.lastChild.name === ']') {
      const [object, , number] = children(node);
      const part = object.name === 'VariableName' && partsOf(text, top, object)?.[textOf(text, number)];
      if (part) add(node, `${textOf(text, object)}.${part}`);
    }
    if (!FUNCTIONS.includes(name)) return;
    paramsOf(node).forEach((one, k) => {
      if (one.name === 'ArrayPattern' && getsPlaces(text, top, node, k)) add(one, `{ ${LED.join(', ')} }`);
    });
  });
  return out;
}
/** What colors(time, settings) calls its two arguments here: { time, settings }. */
export function argumentNames(text, top = parse(text)) {
  const out = { time: 'time', settings: 'settings' };
  top.cursor().iterate(node => {
    if (!['MethodDeclaration', 'Property'].includes(node.name) || callerOf(text, node.node) !== 'colors') return;
    const own = node.node.getChild('ParamList') ? node.node : node.node.lastChild;
    const [time, settings] = paramsOf(own).map(p => textOf(text, p));
    Object.assign(out, time && { time }, settings && { settings });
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
      out.add(found.kind === 'math' ? 'Math.' + found.name : found.name);
  });
  return [...out];
}
/** The lines of a text, from 1, that an earlier one does not have. Comments and imports do not count. */
export function newLines(before, after) {
  const plain = s => s.split('\n').map(line => line.replace(/\s*\/\/ .*$|^import .*$/, '').trim());
  const a = plain(before);
  const b = plain(after);
  const same = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--)
    for (let k = b.length - 1; k >= 0; k--)
      same[i][k] = a[i] === b[k] ? same[i + 1][k + 1] + 1 : Math.max(same[i + 1][k], same[i][k + 1]);
  const out = [];
  for (let i = 0, k = 0; k < b.length;) {
    if (i < a.length && a[i] === b[k]) {
      i++;
      k++;
    } else if (i < a.length && same[i + 1][k] >= same[i][k + 1]) i++;
    else {
      if (b[k]) out.push(k + 1);
      k++;
    }
  }
  return out;
}

// ----------------------------------------------------- comments in other languages
/** The comments of a text, each as one sentence: [{ from, to, said, indent, kind }]. Lines that follow each other
 * belong together. */
export function commentsOf(text, top = parse(text)) {
  const out = [];
  top.cursor().iterate(({ name, from, to }) => {
    if (name !== 'LineComment' && name !== 'BlockComment') return;
    const start = text.lastIndexOf('\n', from - 1) + 1;
    const indent = text.slice(start, from);
    const alone = !indent.trim();
    const last = out.at(-1);
    const said = text
      .slice(from, to)
      .replace(/^\/\*\*?|\*\/$/g, '')
      .replace(/^\s*(\/\/|\*(?!\/))/gm, '')
      .replace(/\s+/g, ' ')
      .trim();
    if (
      name === 'LineComment' &&
      alone &&
      last?.kind === 'lines' &&
      last.indent === indent &&
      text.slice(last.to, start).trim() === '' &&
      !text.slice(last.to, start).slice(1).includes('\n')
    ) {
      last.to = to;
      last.said += ' ' + said;
      return;
    }
    const line = alone ? 'lines' : 'beside';
    out.push({ from, to, said, indent: alone ? indent : '', kind: name === 'BlockComment' ? 'block' : line });
  });
  return out;
}
const WIDTH = 78;
function wrapped(words, width) {
  const lines = [''];
  for (const word of words.split(' ')) {
    if (lines.at(-1) && lines.at(-1).length + word.length >= width) lines.push('');
    lines[lines.length - 1] += (lines.at(-1) ? ' ' : '') + word;
  }
  return lines;
}
/** The text with its comments in another language: `sentences` has them by the English ones. */
export function translated(text, sentences) {
  let out = text;
  for (const { from, to, said, indent, kind } of commentsOf(text).reverse()) {
    if (!Object.hasOwn(sentences, said)) continue;
    const lines = kind === 'beside' ? [sentences[said]] : wrapped(sentences[said], WIDTH - indent.length);
    out =
      out.slice(0, from) +
      (kind === 'block' ? `/** ${lines.join(`\n${indent} * `)} */` : lines.map(l => '// ' + l).join('\n' + indent)) +
      out.slice(to);
  }
  return out;
}
