/* What the effect editor knows about the text of a program: where its imports
 * and settings are, how to find a loop without an end, and how one of our own
 * effects becomes a file of its own. The tree of the text comes from the
 * editor's parser (web/vendor/codemirror), which also reads what is half typed.
 */
import { javascriptLanguage } from '../../../vendor/codemirror/codemirror.js';

const MODULE = 'magic-fairy-tree';
const parse = text => javascriptLanguage.parser.parse(text).topNode;
const children = node => {
  const out = [];
  for (let c = node?.firstChild; c; c = c.nextSibling) out.push(c);
  return out;
};
const textOf = (text, node) => text.slice(node.from, node.to);
function* all(node) {
  yield node;
  for (const c of children(node)) yield* all(c);
}
/** Puts pieces into a text: [{ from, to, insert }], in any order. */
export const patched = (text, changes) =>
  [...changes]
    .sort((a, b) => b.from - a.from || b.to - a.to)
    .reduce((s, { from, to = from, insert }) => s.slice(0, from) + insert + s.slice(to), text);

// ---------------------------------------------------------------- the imports
/** The import from 'magic-fairy-tree': { node, group, names }, or null. */
function importOf(text, top = parse(text)) {
  for (const node of children(top)) {
    if (node.name !== 'ImportDeclaration' || !new RegExp(`['"]${MODULE}['"]`).test(textOf(text, node))) continue;
    const group = node.getChild('ImportGroup');
    if (group)
      return {
        node,
        group,
        names: textOf(text, group)
          .slice(1, -1)
          .split(',')
          .map(s => s.trim())
          .filter(Boolean),
      };
  }
  return null;
}
/** The names the code imports from us. */
export const imported = text => (importOf(text)?.names ?? []).map(name => name.split(' ')[0]);
/** Where the imports end: nothing else can stand before that. */
export const importsEnd = text =>
  Math.max(
    0,
    ...children(parse(text))
      .filter(n => n.name === 'ImportDeclaration')
      .map(n => n.to),
  );
/** The line of an import from anywhere else, which only works on a real tree (files beside it) or not at all; or
 * null. */
export function foreignImport(text) {
  const node = children(parse(text)).find(
    n => n.name === 'ImportDeclaration' && !new RegExp(`['"]${MODULE}['"]\\s*;?$`).test(textOf(text, n)),
  );
  return node ? text.slice(0, node.from).split('\n').length : null;
}
/** The change that lets the code use these helpers, too; null if it can already. */
export function importing(text, wanted) {
  const found = importOf(text);
  const missing = wanted.filter(name => !found?.names.some(n => n === name || n.startsWith(name + ' ')));
  if (!missing.length) return null;
  if (!found) return { from: 0, to: 0, insert: `import { ${missing.join(', ')} } from '${MODULE}';\n` };
  return { from: found.group.from, to: found.group.to, insert: `{ ${[...found.names, ...missing].join(', ')} }` };
}

// ---------------------------------------------------------------- the settings
/** The object behind `export default`, also if it only has a name there. */
function exported(text, top = parse(text)) {
  const node = children(top).find(n => n.name === 'ExportDeclaration' && n.getChild('default'));
  return node?.getChild('ObjectExpression') ?? node?.getChild('ArrayExpression') ?? null;
}
const property = (text, object, name) =>
  object?.getChildren('Property').find(p => {
    const key = p.getChild('PropertyDefinition') ?? p.getChild('String');
    return key && textOf(text, key).replace(/^['"]|['"]$/g, '') === name;
  });
const valueOf = p => {
  const parts = children(p);
  const colon = parts.findIndex(n => n.name === ':');
  return colon < 0 ? null : parts[colon + 1];
};
/** The object a value stands for: written there, or under a name of its own above. */
function objectOf(text, top, value) {
  if (value?.name === 'ObjectExpression') return value;
  if (value?.name !== 'VariableName') return null;
  const name = textOf(text, value);
  for (const node of children(top))
    for (const definition of node.name === 'VariableDeclaration' ? node.getChildren('VariableDefinition') : []) {
      if (textOf(text, definition) !== name) continue;
      let next = definition.nextSibling;
      while (next && next.name !== 'ObjectExpression') next = next.nextSibling;
      return next;
    }
  return null;
}
/** The changes that write these settings into `defaults`. What is not written there as a plain value is left out. */
export function settingsInto(text, values) {
  const top = parse(text);
  const p = property(text, exported(text, top), 'defaults');
  const object = p && objectOf(text, top, valueOf(p));
  return Object.entries(values).flatMap(([key, v]) => {
    const node = valueOf(property(text, object, key) ?? { firstChild: null });
    if (!node || !['Number', 'ArrayExpression', 'UnaryExpression'].includes(node.name)) return [];
    const insert = Array.isArray(v) ? `[${v.join(', ')}]` : String(v);
    return insert === textOf(text, node) ? [] : [{ from: node.from, to: node.to, insert }];
  });
}

// ------------------------------------------------------------------ the title
const unquoted = s => s.slice(1, -1).replace(/\\(['"\\])/g, '$1');
const quoted = s => `'${s.replace(/[\\']/g, '\\$&')}'`;
/** The text of the title a person sees in this language, as a node; undefined if there is none that can be read. */
function titleAt(text, object, language) {
  const p = property(text, object, 'title');
  const value = p && valueOf(p);
  if (value?.name !== 'ObjectExpression') return value?.name === 'String' ? value : undefined;
  const each = [language, 'en'].map(l => property(text, value, l)).find(Boolean) ?? value.getChild('Property');
  return each && valueOf(each)?.name === 'String' ? valueOf(each) : undefined;
}
/** The title in the code, or null. */
export function titleIn(text, language) {
  const node = titleAt(text, exported(text), language);
  return node ? unquoted(textOf(text, node)) : null;
}
/** The change that writes a title into the code; null if there is no place for it. */
export function titleInto(text, title, language) {
  const object = exported(text);
  const node = titleAt(text, object, language);
  if (node) return { from: node.from, to: node.to, insert: quoted(title) };
  if (object?.name !== 'ObjectExpression' || property(text, object, 'title')) return null;
  return {
    from: object.from + 1,
    to: object.from + 1,
    insert: `${/^\s*\n/.test(text.slice(object.from + 1)) ? '\n ' : ''} title: ${quoted(title)},`,
  };
}

/** The same program with this title, if it has a place for one. */
export function titled(text, title, language) {
  const change = titleInto(text, title, language);
  return change ? patched(text, [change]) : text;
}

// ------------------------------------------------------------ what must not be used
/** Math.random and the clocks: every string would show something else. { name, line, clock } of the first, or null. */
export function unsteady(text) {
  for (const node of all(parse(text))) {
    const said = ['MemberExpression', 'NewExpression'].includes(node.name)
      ? textOf(text, node).replace(/\s+/g, ' ')
      : '';
    const [name] = /^(Math\.random|Date\.now|performance\.now|new Date)\b/.exec(said) ?? [];
    if (name) return { name, line: text.slice(0, node.from).split('\n').length, clock: name !== 'Math.random' };
  }
  return null;
}

// ---------------------------------------------------------- loops without an end
const LOOPS = ['ForStatement', 'WhileStatement', 'DoStatement'];
/* One second after a picture was begun it is clear that something does not end.
 * But which loop? Several may be going round, one inside the other. So all that
 * still turn are counted for a moment: the one that turns least is the outermost. */
const COUNTER = `const __turn = (() => {
  let began = 0, last = 0, counts = {}, n = 0;
  const now = () => Date.now();
  return line => {
    if (++n % 64 && !counts.on) return;
    const t = now();
    if (t - last > 200 && !counts.on) began = t;
    last = t;
    if (t - began < 1000) return;
    if (!counts.on) counts.on = t;
    counts[line] = (counts[line] ?? 0) + 1;
    if (t - counts.on <= 300) return;
    delete counts.on;
    const turning = Object.entries(counts).filter(([, c]) => c > 1).sort((a, b) => a[1] - b[1]);
    throw Object.assign(new Error('endless'), { loop: Number(turning[0]?.[0] ?? line) });
  };
})(); `.replace(/\n */g, ' '); // on one line, or the lines of the program would move
/** The same program, but a loop that does not end throws { loop: its line }. Every line stays where it was. */
export function countingLoops(text) {
  const changes = [];
  for (const node of all(parse(text))) {
    if (!LOOPS.includes(node.name)) continue;
    const line = text.slice(0, node.from).split('\n').length;
    const body = node.name === 'DoStatement' ? children(node)[1] : node.lastChild;
    if (!body || body.name === '⚠') continue;
    if (body.name === 'Block') changes.push({ from: body.from + 1, insert: ` __turn(${line});` });
    else changes.push({ from: body.from, insert: `{ __turn(${line}); ` }, { from: body.to, insert: ' }' });
  }
  return COUNTER + patched(text, changes);
}

// ------------------------------------------------------------ our own, looked into
const declared = node =>
  node.name === 'ExportDeclaration' ? children(node).find(n => /Declaration$/.test(n.name)) : node;
/** What a file declares at the top: name -> its declaration. */
function declarations(text, top = parse(text)) {
  const out = new Map();
  for (const outer of children(top)) {
    const node = declared(outer);
    if (node && ['VariableDeclaration', 'FunctionDeclaration', 'ClassDeclaration'].includes(node.name))
      for (const d of node.getChildren('VariableDefinition')) out.set(textOf(text, d), node);
  }
  return out;
}
/** What a file imports: [{ name, as, from }]. */
const importsOf = (text, top) =>
  children(top)
    .filter(n => n.name === 'ImportDeclaration')
    .flatMap(node => {
      const from = textOf(text, node.getChild('String')).slice(1, -1);
      const group = node.getChild('ImportGroup');
      return group
        ? textOf(text, group)
            .slice(1, -1)
            .split(',')
            .map(s => s.trim())
            .filter(Boolean)
            .map(s => {
              const [name, as = name] = s.split(/\s+as\s+/);
              return { name, as, from };
            })
        : [];
    });
const uses = (text, node) => new Set([...all(node)].filter(n => n.name === 'VariableName').map(n => textOf(text, n)));

/** One of our effects as a file that stands alone. `read(name)` gives a file of
 * web/, `helpers` are the names 'magic-fairy-tree' has. What else it imports is copied into it. */
export async function standingAlone(id, file, { read, helpers, title }) {
  const text = await read(file);
  const top = parse(text);
  const taken = new Set(declarations(text, top).keys());
  const wanted = new Set();
  const copied = [];
  async function bring({ name, as, from }, base) {
    if (helpers.includes(name)) return void wanted.add(as === name ? name : `${name} as ${as}`);
    if (taken.has(as)) return;
    taken.add(as);
    const place = new URL(from, 'http://x/' + base).pathname.slice(1);
    const theirs = await read(place);
    const theirTop = parse(theirs);
    const node = declarations(theirs, theirTop).get(name);
    if (!node) throw new Error(`${name} is not in ${place}`);
    const needs = uses(theirs, node);
    const own = declarations(theirs, theirTop);
    const broughtIn = importsOf(theirs, theirTop);
    for (const need of needs) {
      if (need === name) continue;
      const known = broughtIn.find(i => i.as === need);
      if (known) await bring(known, place);
      else if (own.has(need)) await bring({ name: need, as: need, from: './' + place.split('/').at(-1) }, place);
    }
    copied.push(textOf(theirs, node));
  }
  for (const one of importsOf(text, top)) await bring(one, file);
  const changes = children(top)
    .filter(n => n.name === 'ImportDeclaration')
    .map(n => ({ from: n.from, to: n.to + (text[n.to] === '\n' ? 1 : 0), insert: '' }));
  // Where a file has several effects, only the one that was asked for.
  let object = exported(text, top);
  if (object?.name === 'ArrayExpression') {
    const one = object.getChildren('ObjectExpression').find(o => {
      const p = property(text, o, 'id');
      return p && textOf(text, valueOf(p)).slice(1, -1) === id;
    });
    changes.push({ from: object.from, to: one.from, insert: '' }, { from: one.to, to: object.to, insert: '' });
    object = one;
  }
  const idAt = property(text, object, 'id');
  const said = `title: ${JSON.stringify(title)
    .replace(/"(\w+)":/g, ' $1: ')
    .replace(/}$/, ' }')}`;
  if (idAt) changes.push({ from: idAt.from, to: idAt.to, insert: said });
  const names = [...wanted].sort();
  const first = names.length ? `import { ${names.join(', ')} } from '${MODULE}';\n\n` : '';
  return (first + [...copied, patched(text, changes).trim()].join('\n') + '\n').replace(/^export (?!default)/gm, '');
}
/** Which file of effects/ has the effect with this id. */
export async function fileOf(id, read) {
  const files = [...(await read('effects/index.js')).matchAll(/from '\.\/([\w/]+\.js)'/g)].map(m => m[1]);
  const likely = f => {
    const name = f.split('/').at(-1).slice(0, -3);
    if (name === id) return 0;
    return id.startsWith(name) ? 1 : 2;
  };
  for (const file of files.sort((a, b) => likely(a) - likely(b)))
    if (new RegExp(`\\bid: '${id}'`).test(await read('effects/' + file))) return 'effects/' + file;
  return null;
}
