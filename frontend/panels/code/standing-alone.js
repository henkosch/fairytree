/* One of our own effects as a program for the editor: its story first, then the
 * effect, then its functions. A file may hold several effects, so what the others
 * need is left out. An effect may build on another one: what it uses of that comes last.
 */
import { MODULE, exported, importsIn, namesIn, patched, property, quoted, valueOf } from './source.js';
import { all, children, parse, textOf } from './syntax.js';

const DECLARATIONS = ['VariableDeclaration', 'FunctionDeclaration'];
const isComment = node => node.name === 'BlockComment' || node.name === 'LineComment';

// ------------------------------------------------------------------ the files
/** A file with effects, and in `others` those it builds on. `declared` has what stands at the top of it, by name, and
 * `helpers` the names it imports from us. */
async function readFile(file, read) {
  const text = await read(file);
  const top = parse(text);
  const declared = new Map();
  for (const node of children(top)) {
    const declaration = [node, ...children(node)].find(one => DECLARATIONS.includes(one.name));
    for (const name of declaration?.getChildren('VariableDefinition') ?? []) declared.set(textOf(text, name), node);
  }
  const out = { text, top, declared, helpers: [], others: [] };
  for (const node of importsIn(top)) {
    const from = textOf(text, node.getChild('String')).slice(1, -1);
    if (from === '../helpers.js') out.helpers.push(...namesIn(text, node));
    else out.others.push(await readFile(new URL(from, 'http://x/' + file).pathname.slice(1), read));
  }
  return out;
}
/** The names that are used in a text, also as { name }. */
function namesUsedIn(text, node = parse(text)) {
  const isUse = one => one.name === 'VariableName' || (one.name === 'PropertyDefinition' && !one.nextSibling);
  return [...all(node)].filter(isUse).map(one => textOf(text, one));
}
/** All that a text uses of the files: the nodes that declare it, and those that declare what these use, and so on. */
function neededFor(text, files) {
  const needed = new Set();
  function add(name) {
    const home = files.find(({ declared }) => declared.has(name));
    const node = home?.declared.get(name);
    if (!node || needed.has(node)) return;
    needed.add(node);
    namesUsedIn(home.text, node).forEach(add);
  }
  namesUsedIn(text).forEach(add);
  return needed;
}

// ------------------------------------------------------------------- what is left of them
/** `// ------- the flames` belongs to all that comes below it, and not to the next function alone. */
const HEADING = /^\/\/ -{4}/;
/** Where something begins: with the comment above it. */
function beginOf(text, node) {
  const above = node.prevSibling;
  if (!above || !isComment(above) || HEADING.test(textOf(text, above))) return node.from;
  const isBesideCode = /\S/.test(text.slice(text.lastIndexOf('\n', above.from) + 1, above.from));
  return isBesideCode || /\n\s*\n/.test(text.slice(above.to, node.from)) ? node.from : beginOf(text, above);
}
/** A file with only what is `needed`, and without its imports and its story. `changes` are for the rest. */
function shortened({ text, top, declared }, needed, changes) {
  const lineAfter = at => (text.indexOf('\n', at) + 1 || text.length);
  const gone = [...importsIn(top), ...new Set(declared.values())].filter(node => !needed.has(node));
  const cuts = gone.map(node => ({ from: beginOf(text, node), to: lineAfter(node.to), insert: '' }));
  return patched(text, [...cuts, ...changes])
    .replace(/^\/\*[^]*?\*\//, '')
    .replace(/^export (?!default)/gm, '')
    .replace(/^\/\/ -{4}.*\n(?=\s*(\/\/ -{4}|(?![^])))/gm, '') // a heading that has nothing below it now
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

// ------------------------------------------------------------------- the settings
/** The settings that stand under this name, as the text in their braces. */
function settingsNamed(name, files) {
  const { text, declared } = files.find(file => file.declared.has(name));
  let node = [...all(declared.get(name))].find(one => one.name === 'VariableDefinition' && textOf(text, one) === name);
  while (node.name !== 'ObjectExpression') node = node.nextSibling;
  return settingsIn(text, node, files);
}
/** The text in the braces of some settings. `...OTHERS` is written out, and what is given anew changes its value there. */
function settingsIn(text, object, files) {
  const [first, ...own] = object.getChildren('Property');
  if (!first.getChild('Spread')) return text.slice(object.from + 1, object.to - 1).trimEnd();
  let settings = settingsNamed(textOf(text, first.getChild('VariableName')), files);
  let rest = text.slice(first.to + 1, object.to - 1).trim().replace(/[^,]$/, '$&,');
  for (const one of own) {
    const change = changeOf(settings, textOf(text, one.getChild('PropertyDefinition')), textOf(text, valueOf(one)));
    if (!change) continue;
    settings = patched(settings, [change]);
    rest = rest.replace(textOf(text, one), '').replace(/^,\s*/, '');
  }
  return /\w/.test(rest) ? `${settings}\n  ${rest}` : settings;
}
/** The change that gives one of some settings another value; null if it is not among them. */
function changeOf(settings, name, value) {
  const before = '({', text = `${before}${settings}})`;
  const object = [...all(parse(text))].find(node => node.name === 'ObjectExpression');
  const found = property(text, object, name);
  if (!found) return null;
  const { from, to } = valueOf(found);
  return { from: from - before.length, to: to - before.length, insert: value };
}

// ------------------------------------------------------------------ the program
/** The effect with this id, where a file may have several. */
function effectIn({ text, top }, id) {
  const object = exported(text, top);
  const isIt = one => textOf(text, valueOf(property(text, one, 'id'))) === quoted(id);
  return object.name === 'ArrayExpression' ? object.getChildren('ObjectExpression').find(isIt) : object;
}
/** The effect as it stands in the program: a title in the place of its id, and its settings written out. */
function written({ text }, object, title, files) {
  const inWords = Object.entries(title).map(([language, words]) => `${language}: ${quoted(words)}`);
  const id = property(text, object, 'id');
  const changes = [{ from: id.from, to: id.to, insert: `title: { ${inWords.join(', ')} }` }];
  const defaults = property(text, object, 'defaults');
  const value = valueOf(defaults) ?? defaults;
  if (value.name !== 'ObjectExpression' || value.getChild('Property').getChild('Spread')) {
    const isName = value.name !== 'ObjectExpression';
    const settings = isName ? settingsNamed(textOf(text, value), files) : settingsIn(text, value, files);
    const insert = `defaults: {${settings.replace(/\n(?=.)/g, '\n  ')}\n  }`;
    changes.push({ from: defaults.from, to: defaults.to, insert });
  }
  if (object.parent.name !== 'ArrayExpression') return patched(text.slice(0, object.to), changes).slice(object.from);
  // One of a list stands there in a line or two: here each property gets its own.
  const lines = object.getChildren('Property').map(one => {
    const change = changes.find(({ from }) => from === one.from);
    return `  ${change?.insert ?? textOf(text, one)},\n`;
  });
  return `{\n${lines.join('')}}`;
}
const MOST = 110; // characters in a line
/** The line that imports these helpers, or some lines. */
function importLine(names) {
  const line = `import { ${names.join(', ')} } from '${MODULE}';`;
  if (line.length <= MOST) return line;
  const lines = [''];
  for (const name of names) {
    if (lines.at(-1).length + name.length > MOST) lines.push('');
    lines[lines.length - 1] += ` ${name},`;
  }
  return `import {\n${lines.map(one => ' ' + one).join('\n')}\n} from '${MODULE}';`;
}
/** In our files the comments stand in a column, and the headings go to the edge. On a phone that would break every
 * such line in two. */
const narrow = text => text.replace(/(\S) {2,}(?=\/\/ )/g, '$1  ').replace(/^\/\/ -{4,}/gm, '// ----');

/** One of our effects as a program that stands alone. `read(name)` gives a file of the program, `title` is
 * { en: 'Candles', hu: 'Gyertyák' }, and `builtOn(id)` says that what comes now is from that effect. */
export async function standingAlone(id, file, { read, title, builtOn }) {
  const home = await readFile(file, read);
  const files = [home, ...home.others];
  const object = effectIn(home, id);
  const effect = written(home, object, title, files);
  const needed = neededFor(`(${effect})`, files);
  const textFrom = (one, wanted) => {
    const { from, to } = children(one.top).find(node => node.getChild('default'));
    return shortened(one, needed, [{ from, to, insert: wanted }]);
  };
  const parts = [textFrom(home, `export default ${effect};`)];
  for (const other of home.others) {
    const said = builtOn(/\bid: '(\w+)'/.exec(other.text)[1]);
    parts.push(`// ---- ${said}\n${textFrom(other, '')}`);
  }
  const program = narrow(parts.join('\n\n')) + '\n';
  const used = new Set(namesUsedIn(program));
  const helpers = [...new Set(files.flatMap(one => one.helpers))].filter(name => used.has(name)).sort();
  const [story] = /^\/\*[^]*?\*\/\n/.exec(home.text);
  return `${story}${importLine(helpers)}\n\n${program}`;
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
