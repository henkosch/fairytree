/* Makes a world for the code with nothing in it but the language itself, and
 * hands it the questions that come from main.js.
 *
 * Only texts go in, and only a text is taken from there. Nothing else of this
 * side may ever be within reach of the code, for any function of Node leads to
 * Node. And nothing that comes from there is looked at here, not even a
 * mistake: reading one of its fields may run the code. The tests of the sandbox
 * try the ways out.
 */
import { Buffer } from 'node:buffer';
import fs from 'node:fs';
import process from 'node:process';
import { parentPort } from 'node:worker_threads';
import vm from 'node:vm';
import { harden } from './harden.js';

/** With import(...) the code would get a promise and an error of Node's. No text may have it, not even in a comment. */
const COMMENT = String.raw`/\*(?:[^*]|\*(?!/))*\*/|//[^\n\r\u2028\u2029]*`;
/** What may stand between any two words of it. */
const GAP = `(?:\\s|${COMMENT})*`;
const IMPORT_CALL = new RegExp(`\\bimport${GAP}(?:\\.${GAP}(?:defer|source)${GAP})?\\(`);

const context = vm.createContext(vm.constants.DONT_CONTEXTIFY, { codeGeneration: { strings: false, wasm: false } });
const moduleOf = (text, name) => new vm.SourceTextModule(text, { context, identifier: name });
const problem = values => ({ problem: JSON.stringify(values) });

let bridge = null;                         // functions of that world: the only ones that are ever called here
let helpers = null;                      // the module 'magic-fairy-tree'
let code = null;                         // the module of the code

async function runOurs(name, find = () => {}) {
  const module = moduleOf(fs.readFileSync(new URL(name, import.meta.url), 'utf8'), name);
  await module.link(find);
  await module.evaluate();
  return module.namespace;
}
/** Our own part of that world, which answers for the code. */
async function prepare({ library, imports, layout, files }) {
  await runOurs('strip-globals.js');
  const ours = new Map(library.map(({ name, text }) => [name, moduleOf(text, name)]));
  const nameFrom = (what, file) => new URL(what, 'http://program/' + file).pathname.slice(1);
  const find = (what, from) => ours.get(imports[what] ?? nameFrom(what, from.identifier));
  bridge = { ...await runOurs('bridge.js', find) };
  helpers = find('magic-fairy-tree');
  await helpers.link(find);
  bridge.open(JSON.stringify({ layout, files: Object.keys(files) }));
}

/** Reads the code. None of it runs yet, so whatever is wrong with it is an error of ours. */
async function read({ file, files }) {
  const modules = new Map([['magic-fairy-tree', helpers]]);
  let reading = null;                    // the name of the file, until all of them are read
  let refused = null;
  try {
    for (const [name, text] of Object.entries(files)) {
      reading = name;
      const call = IMPORT_CALL.exec(text);
      if (call) return cannotImport('import(...)', name, text.slice(0, call.index).split('\n').length);
      modules.set('./' + name, moduleOf(text, name));
    }
    reading = null;
    code = modules.get('./' + file);
    await code.link((what, from) => {
      if (!modules.has(what)) refused = cannotImport(what, from.identifier);
      return modules.get(what);
    });
  } catch (e) {
    return refused ?? problem({ message: e.message, ...(reading && { file: reading }) });
  }
  return { told: '' };
}
const cannotImport = (name, file, line) => problem({ reason: 'import', values: { name }, file, line });

/** An answer from there, if it is a text. Anything else is not touched. */
function answerOf(said) {
  if (typeof said !== 'string') return problem({ reason: 'rules' });
  const text = said.slice(1);
  if (said[0] === 'F') return { frames: Buffer.from(text, 'latin1').toString('base64') };
  return said[0] === 'T' ? { told: text } : { problem: text };
}

/** What to do with the next question: the first brings the code, the second starts it, all others want pictures. */
let answer = begin;
async function begin(question) {
  const given = JSON.parse(question);
  try {
    await prepare(given);
  } catch (e) {
    return problem({ message: `the sandbox for own effects does not work with Node ${process.version}: ${e.message}` });
  }
  const told = await read(given);
  answer = start;
  return told;
}
async function start() {
  answer = question => answerOf(bridge.frames(question));
  // The last moment before a stranger moves in.
  harden();
  try {
    await code.evaluate();
  } catch (mistake) {
    return answerOf(bridge.mistake(mistake));
  }
  return answerOf(bridge.take(code.namespace));
}

let line = Promise.resolve();
parentPort.on('message', question => {
  line = line.then(async () => {
    parentPort.postMessage(await answer(question));
  });
  // Something of ours does not work. The end of this thread says so.
  line.catch(() => process.exit());
});
