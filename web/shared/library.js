/* The files of the program that code in the sandbox is given: the helpers an
 * effect can import, what draws it, and what checks its pictures. The sandbox
 * can load nothing itself, so they are read here and handed in. */
const WEB = new URL('../../', import.meta.url);
export const HELPERS = 'effects/helpers.js', DRAW = 'effects/draw.js', CHECK = 'shared/frame-check.js';

export async function fromServer(name) {
  const answer = await fetch(new URL(name, WEB));
  if (!answer.ok) throw new Error(`${name}: ${answer.status}`);
  return answer.text();
}
/** [{ name, text }], every file after those it imports. */
export async function readLibrary(read = fromServer) {
  const files = [], known = new Set();
  async function add(name) {
    if (known.has(name)) return;
    known.add(name);
    const text = await read(name);
    for (const [, other] of text.matchAll(/^(?:import|export)\b[^;]*?\bfrom\s*'(\.[^']+)'/gm)) await add(new URL(other, 'http://x/' + name).pathname.slice(1));
    files.push({ name, text });
  }
  for (const name of [HELPERS, DRAW, CHECK]) await add(name);
  return files;
}
