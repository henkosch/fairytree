/* The first thing that runs in the world of the code (world.js): takes away
 * what leads out of it, and nails down what Node itself uses of it. */
const { defineProperty, freeze } = Object;
const { apply } = Reflect;
const { includes } = String.prototype;

// None of them draws anything. WebAssembly is a program, too; and what a
// FinalizationRegistry calls has nobody who would catch its mistakes.
for (const name of ['WebAssembly', 'SharedArrayBuffer', 'Atomics', 'FinalizationRegistry']) delete globalThis[name];

/** Where an error happened, as a text: a line FILE:LINE:COLUMN for every place on the way, as far as it is
 * in this world. Usually Node writes that, and hands the code objects of its own while it does. */
function placesOf(error, places) {
  let text = 'Error';
  for (let i = 0; i < places.length; i++) {
    const file = places[i].getFileName();
    // Outside they are addresses, like node:vm, and nobody's business.
    if (typeof file !== 'string' || apply(includes, file, [':'])) continue;
    text += `\n${file}:${places[i].getLineNumber()}:${places[i].getColumnNumber()}`;
  }
  return text;
}
defineProperty(Error, 'prepareStackTrace', { value: placesOf, writable: false, configurable: false });
defineProperty(globalThis, 'Error', { value: Error, writable: false, configurable: false });
// Node waits for the code with `await`, which calls `then` with functions of its own.
freeze(Promise);
freeze(Promise.prototype);

// What a browser has as well, and effects may use.
const nothing = () => {};
const says = ['log', 'info', 'warn', 'error', 'debug', 'table', 'trace', 'time', 'timeEnd'];
globalThis.console = Object.fromEntries(says.map(name => [name, nothing]));
globalThis.performance = { now: () => Date.now() };
