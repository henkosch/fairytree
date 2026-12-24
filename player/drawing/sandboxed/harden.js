/* A wall behind the wall. Nothing of this thread should ever be within reach of
 * the code. If something is all the same, an error of Node's for example, it
 * must be of no use: no way to make programs from text (a flag in drawing/sandbox.js),
 * nothing that can be changed, and nothing in `process` that leads to the
 * parts of Node. */
import process from 'node:process';

const WITHOUT_CONSTRUCTOR = ['Math', 'JSON', 'Reflect', 'Intl'];
const LEADS_TO_NODE = [
  'getBuiltinModule', 'binding', '_linkedBinding', 'dlopen', 'mainModule', 'kill', '_debugProcess', 'env', 'report',
  '_kill', 'execve', '_getActiveHandles', '_getActiveRequests', 'loadEnvFile', 'moduleLoadList',
];
const REACHES_OUT = [
  'fetch', 'WebSocket', 'EventSource', 'BroadcastChannel', 'MessageChannel', 'process', 'Buffer', 'navigator',
];

/** Everything the language has, as this thread sees it. */
function partsOfTheLanguage() {
  const parts = WITHOUT_CONSTRUCTOR.map(name => globalThis[name]);
  for (const name of Object.getOwnPropertyNames(globalThis)) {
    const { value } = Object.getOwnPropertyDescriptor(globalThis, name);
    if (typeof value === 'function') parts.push(value, value.prototype);
  }
  const iterator = Object.getPrototypeOf([][Symbol.iterator]());
  parts.push(iterator, Object.getPrototypeOf(iterator));
  // The constructors of these have no names.
  for (const one of [function* () {}, async () => {}, async function* () {}, Int8Array]) {
    const kind = Object.getPrototypeOf(one);
    parts.push(kind, kind.constructor, kind.prototype);
  }
  return parts.filter(Boolean);
}
function takeAway(thing, names) {
  for (const name of names) {
    try {
      delete thing[name];
    } catch (e) { /* not in every version */ }
  }
}
/** Only once everything is loaded. */
export function harden() {
  // From Node 26 on a permission can be given back.
  for (const scope of ['fs.read', 'worker']) process.permission.drop?.(scope);
  for (const part of partsOfTheLanguage()) Object.freeze(part);
  takeAway(process, LEADS_TO_NODE);
  takeAway(globalThis, REACHES_OUT);
}
