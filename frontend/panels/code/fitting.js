/* What cannot be right in a program, found without running it: an argument of the
 * wrong kind, a place read by numbers, chance that is another one on every string.
 */
import { ALL, CALLBACKS, GIVES, LED, OPTIONAL, needOf } from './lists.js';
import { FUNCTIONS, argumentAt, defaultsIn, ownNames, paramsOf } from './meaning.js';
import { all, children, lineOf, parse, positionOf, textOf } from './syntax.js';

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
  sound: ['sound', 'object'],
  list: ['list', 'three', 'places', 'picture'],
  text: ['text', 'number'],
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
  if (!isHelper || GIVES[called] === 'anything') return null;
  return GIVES[called] ?? 'number';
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
  if (argument) return ['settings', 'sound'].includes(argument) ? argument : 'number';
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
  let isBroken = false;
  top.cursor().iterate(({ type, name, node }) => {
    if (type.isError) isBroken = true;
    if (name !== 'CallExpression') return;
    const helper = textOf(text, node.firstChild);
    if (!ALL[helper]?.args || own.includes(helper)) return;
    const given = parts(node.lastChild);
    if (given.some(one => one.name === 'Spread')) return;
    const found = wrongArgument(text, top, helper, given) ?? wrongAnswer(text, top, helper, given);
    if (found) out.push({ name: helper, ...found, ...positionOf(text, node) });
  });
  return isBroken ? [] : out;
}
/** The first argument of a call that is of the wrong kind or missing: { k, need }, or null. */
function wrongArgument(text, top, helper, given) {
  const { args } = ALL[helper];
  const least = args.length - (OPTIONAL[helper] ?? 0);
  const k = args.findIndex((arg, i) => {
    if (!given[i] && i >= least) return false;
    const kind = kindOf(text, top, given[i]);
    return kind && !FITS[needOf(helper, arg)].includes(kind);
  });
  return k < 0 ? null : { k, need: needOf(helper, args[k]) };
}
/** The same for a function that is given to a helper and gives back no colour. */
function wrongAnswer(text, top, helper, given) {
  const k = ALL[helper].args.indexOf('colourOf');
  if (given[k]?.name !== 'ArrowFunction') return null;
  const answer = answerOf(text, top, given[k]);
  if (!answer || FITS.colour.includes(answer)) return null;
  const isForgotten = answer === 'nothing' && given[k].lastChild.name === 'Block';
  return { k, need: isForgotten ? 'return' : 'answer' };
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
  const add = (node, now) => out.push({ ...positionOf(text, node), was: textOf(text, node), now });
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

// ------------------------------------------------------------ what must not be used
/** Math.random and the clocks: every string would show something else. { name, line, clock } of the first, or null. */
export function unsteady(text) {
  for (const node of all(parse(text))) {
    const said = ['MemberExpression', 'NewExpression'].includes(node.name)
      ? textOf(text, node).replace(/\s+/g, ' ')
      : '';
    const [name] = /^(Math\.random|Date\.now|performance\.now|new Date)\b/.exec(said) ?? [];
    if (name) return { name, line: lineOf(text, node), clock: name !== 'Math.random' };
  }
  return null;
}
