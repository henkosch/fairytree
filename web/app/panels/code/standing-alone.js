/* One of our own effects as a program for the editor. It may import nothing but
 * helpers there, so whatever else it uses is copied into it.
 */
import { MODULE, exported, importsIn, namesIn, patched, property, valueOf } from './source.js';
import { all, children, parse, textOf } from './syntax.js';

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
  importsIn(top).flatMap(node => {
    const from = textOf(text, node.getChild('String')).slice(1, -1);
    return namesIn(text, node).map(one => {
      const [name, as = name] = one.split(/\s+as\s+/);
      return { name, as, from };
    });
  });
/** The names that stand somewhere in a node. */
const namesUsedIn = (text, node) =>
  new Set([...all(node)].filter(one => one.name === 'VariableName').map(one => textOf(text, one)));

/** Collects what a program needs: `helpers` it may import, and everything else as text, in the order in which it
 * has to stand. `taken` are the names the program has itself. */
function openCollection({ read, helpers, taken }) {
  const wanted = new Set();
  const copied = [];
  /** Brings what is imported under that name into the file `importer`, and first what that needs itself. */
  async function bring({ name, as, from }, importer) {
    if (helpers.includes(name)) {
      wanted.add(as === name ? name : `${name} as ${as}`);
      return;
    }
    if (taken.has(as)) return;
    taken.add(as);
    const file = new URL(from, 'http://x/' + importer).pathname.slice(1);
    const text = await read(file);
    const top = parse(text);
    const own = declarations(text, top);
    const node = own.get(name);
    if (!node) throw new Error(`${name} is not in ${file}`);
    const imports = importsOf(text, top);
    for (const need of namesUsedIn(text, node)) {
      if (need === name) continue;
      const elsewhere = imports.find(one => one.as === need);
      if (elsewhere) await bring(elsewhere, file);
      else if (own.has(need)) await bring({ name: need, as: need, from: './' + file.split('/').at(-1) }, file);
    }
    copied.push(textOf(text, node));
  }
  return { bring, copied, importLine: () => (wanted.size ? importLineOf([...wanted].sort()) : '') };
}
const importLineOf = names => `import { ${names.join(', ')} } from '${MODULE}';\n\n`;

/** The effect with this id, and the changes that leave only it where a file has several. */
function only(text, top, id) {
  const object = exported(text, top);
  if (object?.name !== 'ArrayExpression') return { object, changes: [] };
  const idOf = one => {
    const node = property(text, one, 'id');
    return node && textOf(text, valueOf(node)).slice(1, -1);
  };
  const one = object.getChildren('ObjectExpression').find(each => idOf(each) === id);
  return {
    object: one,
    changes: [
      { from: object.from, to: one.from, insert: '' },
      { from: one.to, to: object.to, insert: '' },
    ],
  };
}
/** { en: 'Comet' } as it is written in a program. */
const written = title =>
  JSON.stringify(title)
    .replace(/"(\w+)":/g, ' $1: ')
    .replace(/}$/, ' }');

/** One of our effects as a program that stands alone. `read(name)` gives a file of
 * web/, `helpers` are the names 'magic-fairy-tree' has. It gets a title in place of its id. */
export async function standingAlone(id, file, { read, helpers, title }) {
  const text = await read(file);
  const top = parse(text);
  const collection = openCollection({ read, helpers, taken: new Set(declarations(text, top).keys()) });
  for (const one of importsOf(text, top)) await collection.bring(one, file);

  const { object, changes } = only(text, top, id);
  for (const { from, to } of importsIn(top)) changes.push({ from, to: to + (text[to] === '\n' ? 1 : 0), insert: '' });
  const place = property(text, object, 'id');
  if (place) changes.push({ from: place.from, to: place.to, insert: `title: ${written(title)}` });
  const program = [...collection.copied, patched(text, changes).trim()].join('\n') + '\n';
  return (collection.importLine() + program).replace(/^export (?!default)/gm, '');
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
