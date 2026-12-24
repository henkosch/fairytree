/* What the effect editor knows about the text of a program: where its imports,
 * settings and title are, and how to change them.
 */
import { children, lineOf, parse, textOf } from './syntax.js';

export const MODULE = 'magic-fairy-tree';
/** Puts pieces into a text: [{ from, to, insert }], in any order. */
export const patched = (text, changes) =>
  [...changes]
    .sort((a, b) => b.from - a.from || b.to - a.to)
    .reduce((s, { from, to = from, insert }) => s.slice(0, from) + insert + s.slice(to), text);

// ---------------------------------------------------------------- the imports
export const importsIn = top => children(top).filter(node => node.name === 'ImportDeclaration');
/** The names in the braces of an import, as they stand there: 'glow', 'glow as light'. */
export function namesIn(text, node) {
  const group = node.getChild('ImportGroup');
  if (!group) return [];
  const names = textOf(text, group).slice(1, -1).split(',');
  return names.map(name => name.trim()).filter(Boolean);
}
/** The import from 'magic-fairy-tree', as a node, or null. */
function ownImport(text) {
  const isOurs = node => new RegExp(`['"]${MODULE}['"]`).test(textOf(text, node));
  return importsIn(parse(text)).find(node => isOurs(node) && node.getChild('ImportGroup')) ?? null;
}
/** The names the code imports from us. */
export function imported(text) {
  const node = ownImport(text);
  return node ? namesIn(text, node).map(name => name.split(' ')[0]) : [];
}
/** Where the imports end: nothing else can stand before that. */
export const importsEnd = text => Math.max(0, ...importsIn(parse(text)).map(node => node.to));
/** The line of an import from anywhere else, which only works on a real tree (files beside it) or not at all; or
 * null. */
export function foreignImport(text) {
  const isOurs = node => new RegExp(`['"]${MODULE}['"]\\s*;?$`).test(textOf(text, node));
  const node = importsIn(parse(text)).find(one => !isOurs(one));
  return node ? lineOf(text, node) : null;
}
/** The change that lets the code use these helpers, too; null if it can already. */
export function importing(text, wanted) {
  const node = ownImport(text);
  const names = node ? namesIn(text, node) : [];
  const missing = wanted.filter(name => !names.some(one => one === name || one.startsWith(name + ' ')));
  if (!missing.length) return null;
  if (!node) return { from: 0, to: 0, insert: `import { ${missing.join(', ')} } from '${MODULE}';\n` };
  const { from, to } = node.getChild('ImportGroup');
  return { from, to, insert: `{ ${[...names, ...missing].join(', ')} }` };
}

// ---------------------------------------------------------------- the settings
/** The object behind `export default`, also if it only has a name there. */
export function exported(text, top = parse(text)) {
  const node = children(top).find(n => n.name === 'ExportDeclaration' && n.getChild('default'));
  return node?.getChild('ObjectExpression') ?? node?.getChild('ArrayExpression') ?? null;
}
export const property = (text, object, name) =>
  object?.getChildren('Property').find(p => {
    const key = p.getChild('PropertyDefinition') ?? p.getChild('String');
    return key && textOf(text, key).replace(/^['"]|['"]$/g, '') === name;
  });
export const valueOf = p => {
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
export const quoted = s => `'${s.replace(/[\\']/g, '\\$&')}'`;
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
