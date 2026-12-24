/* The one list of the helpers (frontend/panels/code/lists.js), from which the
 * editor makes its cards and suggestions, against the real functions and the
 * table in AGENTS.md. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { GUIDE } from '../help/editor.js';
import { proper } from '../../tools/lib/measure.js';
import { ALL, CALLBACKS, NAMES, OPTIONAL } from '../../frontend/panels/code/lists.js';
import { loadParser, parse } from '../../frontend/panels/code/syntax.js';
import { madeUpSound } from '../../effects/engine/hearing/rhythm.js';
import * as helpers from '../../effects/helpers.js';

await loadParser();

const entries = Object.entries(ALL);
const functions = entries.filter(([, { args }]) => args);

test('every helper is in the list, and nothing else', () => {
  assert.deepEqual([...NAMES].sort(), Object.keys(helpers).sort());
});

test('what has arguments in the list is a function, and has just so many', () => {
  for (const [name, { args, fill }] of entries) {
    assert.equal(typeof helpers[name] === 'function', Boolean(args), name);
    if (!args) continue;
    assert.equal(parameterCount(helpers[name]), args.length, `the arguments of ${name}`);
    assert.equal(fill.length, args.length, `what is put in for ${name}`);
    assert.equal(helpers[name].length, args.length - (OPTIONAL[name] ?? 0), `those of ${name} that must be given`);
  }
});
/** As they stand in its text, also those that may be left out. */
function parameterCount(helper) {
  const inBrackets = parse(`(${helper})`).firstChild.firstChild;
  const list = inBrackets.firstChild.nextSibling.getChild('ParamList');
  return list.getChildren('VariableDefinition').length + list.getChildren('ObjectPattern').length;
}

test('the guide names every helper with the arguments of the list', () => {
  const table = GUIDE.slice(GUIDE.indexOf('### The helpers'), GUIDE.indexOf('### What the real tree'));
  for (const [name, { args, fields }] of functions) {
    const inWords = args.map(arg => {
      if (arg === 'events') return `{ ${fields.join(', ')} }`;
      return arg === 'colourOf' ? `(${CALLBACKS[name].join(', ')}) => colour` : arg;
    });
    const written = `\`${name}(${inWords.join(', ')})\``;
    assert.ok(table.includes(written), `AGENTS.md needs ${written}`);
  }
});

test('every example is short, uses its helper, and works', () => {
  // What stands around an example when somebody puts it in.
  const around = {
    time: 12.3,
    settings: { string: 1 },
    sound: madeUpSound(12.3),
    number: 40,
    index: 40,
    place: helpers.strings[0][40],
  };
  const names = [...NAMES, ...Object.keys(around)];
  const values = [...NAMES.map(name => helpers[name]), ...Object.values(around)];
  for (const [name, { example }] of entries) {
    assert.ok(example.split('\n').length <= 3, `${name}: more than three lines`);
    assert.match(example, new RegExp(`\\b${name}\\b`), name);
    const result = new Function(...names, example)(...values);
    if (!/^return /m.test(example)) continue;
    assert.ok(proper(result.flat(), helpers.strings[0].length), `the example of ${name} returns no picture`);
  }
});
