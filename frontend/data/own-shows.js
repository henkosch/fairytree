/* The effects somebody wrote as files on the server, as shows of this page.
 * Their code runs in the closed box only (sandbox/sandboxed-effect.js): the page itself
 * never loads it. */
import { sandboxedEffect } from '../sandbox/sandboxed-effect.js';

const IMPORTED = /\b(?:from|import)\s*(['"])\.\/(_[\w-]*\.js)\1/g;

async function textOf(version, name) {
  const answer = await fetch(`own-effects/${version}/${name}`);
  if (!answer.ok) throw new Error(`${name}: ${answer.status}`);
  return answer.text();
}
/** The text of a file, and those it imports, each after those it needs itself. */
async function readAll(version, file) {
  const beside = [];
  const known = new Set();
  async function addImportsOf(text) {
    for (const [, , name] of text.matchAll(IMPORTED)) {
      if (known.has(name)) continue;
      known.add(name);
      const needed = await textOf(version, name);
      await addImportsOf(needed);
      beside.push({ name, text: needed });
    }
  }
  const code = await textOf(version, file);
  await addImportsOf(code);
  return { code, beside };
}

const known = new Map(); // id -> { version, effect }
/** The same effect for as long as it is the same version: that is how the view knows that it goes on. */
function effectOf({ id, version, file, mood, sound, defaults }) {
  if (known.get(id)?.version !== version) {
    const effect = sandboxedEffect({ id, mood, sound, defaults, read: () => readAll(version, file) });
    known.set(id, { version, effect });
  }
  return known.get(id).effect;
}
/** The shows of a list from the server. */
export const ownShows = (list = []) => list.map(one => ({ ...one, effect: effectOf(one) }));
