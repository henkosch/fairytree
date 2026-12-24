/* The files of the program that code in a sandbox is given: the helpers an
 * effect can import, and what answers for it. A sandbox can load nothing itself,
 * so they are read outside and handed in. */
export const HELPERS = 'effects/helpers.js';
export const EFFECT_HOST = 'effects/engine/effect-host.js';

const IMPORTED = /^(?:import|export)\b[^;]*?\bfrom\s*'(\.[^']+)'/gm;
/** What a file of the program means by './other.js': its name from the folder of the program on, as in HELPERS. */
export const nameFrom = (name, other) => new URL(other, 'http://program/' + name).pathname.slice(1);

/** [{ name, text }], every file after those it imports. `read(name)` resolves to the text of a file. */
export async function readSandboxFiles(read) {
  const files = [];
  const known = new Set();
  async function add(name) {
    if (known.has(name)) return;
    known.add(name);
    const text = await read(name);
    for (const [, other] of text.matchAll(IMPORTED)) await add(nameFrom(name, other));
    files.push({ name, text });
  }
  for (const name of [HELPERS, EFFECT_HOST]) await add(name);
  return files;
}
