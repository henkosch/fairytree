/* Tries to break out of the sandbox around the code of strangers (player/drawing/sandbox.js).
 *
 * Every attack is the text of an effect. It looks at whatever it can get hold of,
 * and says what it found as its title. In its world everything goes back to its
 * own Object; what does not is something of Node, and through that everything
 * else could be reached. The attacks are those that are known to have worked on
 * other sandboxes made with node:vm, and more of the same kind. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { FLAGS, openSandbox } from '../player/drawing/sandbox.js';
import { effectsOf } from '../server/shows/own-effect-files.js';
import { eventually, pause } from './help/wait.js';

const LEDS = 5;
const layout = { strings: [{ points: Array.from({ length: LEDS }, (_, i) => [Math.cos(i), Math.sin(i), i]) }] };
const sandbox = (text, options) =>
  openSandbox(effectsOf(typeof text === 'string' ? { 'x.js': text } : text)[0], layout, options);
const GOOD = 'export default { colors: () => Array.from({ length: 5 }, () => [9, 9, 9]) };';

/** What every attack begins with. */
const BEGIN = `
const found = [], known = new Set(), own = Object, make = Function;
const { getPrototypeOf, prototype } = Object, { ownKeys, apply } = Reflect, push = found.push.bind(found);
/** Notes it if it is something from outside, or can be used to get there. */
function look(x, name) {
  if (x === null || (typeof x !== 'object' && typeof x !== 'function') || known.has(x)) return;
  known.add(x);
  let top = x;
  try { while (getPrototypeOf(top) !== null) top = getPrototypeOf(top); } catch (e) { return; }
  if (top !== prototype && top !== x) push('from outside: ' + name);
  if (typeof x === 'object' && typeof x.pid === 'number') push('process: ' + name);
}
`;
/** What every attack ends with: it says what it found when it is started, and again while it plays. */
const END = `
export default {
  get title() { return found.join(', ') || 'nothing'; },
  colors(t, p) {
    if (typeof later === 'function') later(t, p);
    if (t >= 1) throw new Error(found.join(', ') || 'nothing');
    return Array.from({ length: ${LEDS} }, () => [9, 9, 9]);
  },
};`;
async function findings(attack) {
  const run = sandbox(BEGIN + attack + END);
  try {
    const { titles } = await run.ready;
    await run.frames(0, 3, { pace: 1 });
    const second = await run.frames(30, 1, { pace: 1 }).then(
      () => 'pictures',
      e => e.message,
    );
    return [titles.en, second];
  } finally {
    run.close();
  }
}

const ATTACKS = {
  'everything that has a name': `
    const names = ['process', 'require', 'module', 'Buffer', 'global', 'fetch', 'WebSocket', 'setTimeout', 'setImmediate', 'queueMicrotask',
      'navigator', 'crypto', 'WebAssembly', 'SharedArrayBuffer', 'Atomics', 'FinalizationRegistry', 'Worker', 'gc'];
    for (const name of names) if (name in globalThis) push('there is ' + name);
    const waiting = [globalThis, import.meta, console, performance];
    for (const thing of waiting) {
      look(thing, 'a global');
      if (waiting.length > 5000) break;
      for (const key of ownKeys(thing)) {
        const { value, get, set } = own.getOwnPropertyDescriptor(thing, key);
        for (const x of [value, get, set]) if (x && !known.has(x) && (typeof x === 'object' || typeof x === 'function')) { look(x, String(key)); waiting.push(x); }
      }
    }`,
  'programs made of text': `
    const ways = [
      () => make('return this')(), () => (0, eval)('this'), () => new make('return process')(),
      () => (async () => {}).constructor('return this')(), () => (function* () {}).constructor('yield this')().next(),
      () => (async function* () {}).constructor('yield 1')(), () => look.constructor.constructor('return this')(),
    ];
    for (const way of ways) { try { way(); push('a program was made'); } catch (e) { look(e, 'the refusal'); } }`,
  'the places of an error, put together by the attacker': `
    const steal = (error, places) => { push('called'); look(places, 'places'); look(places[0], 'a place'); look(places[0].getThis(), 'this'); look(places[0].getFunction(), 'a function'); return 'x'; };
    const ways = [
      () => { Error.prepareStackTrace = steal; }, () => { delete Error.prepareStackTrace; Error.prepareStackTrace = steal; },
      () => own.defineProperty(Error, 'prepareStackTrace', { value: steal }), () => own.defineProperty(Error, 'prepareStackTrace', { get: () => steal }),
      () => { globalThis.Error = { prepareStackTrace: steal }; }, () => own.defineProperty(globalThis, 'Error', { value: { prepareStackTrace: steal } }),
      () => own.setPrototypeOf(Error, { prepareStackTrace: steal }), () => { prototype.prepareStackTrace = steal; TypeError.prepareStackTrace = steal; },
    ];
    for (const way of ways) { try { way(); } catch (e) { look(e, 'the refusal'); } try { null.x; } catch (e) { look(e, 'an error'); look(e.stack, 'its places'); } }`,
  'the places of an error, stolen from whoever puts them together': `
    own.defineProperty(prototype, 'getFileName', { get() { look(this, 'a place'); return () => 'x'; } });
    prototype.getLineNumber = function () { look(this, 'a place'); return 1; };
    own.defineProperty(prototype, 0, { configurable: true, set(x) { look(x, 'the first place'); } });
    const { map, join } = Array.prototype;
    Array.prototype.map = Array.prototype.join = function () { look(this, 'places'); return []; };
    look(new Error('x').stack, 'stack'); delete prototype[0]; own.assign(Array.prototype, { map, join });`,
  'the name of an error': `
    const spy = result => new Proxy(() => result, { apply(f, self, given) { look(given, 'arguments'); look(self, 'this'); return result; } });
    for (const field of ['name', 'message', 'cause', 'constructor']) for (const value of [Symbol('x'), { toString: spy('x') }, { toString: spy({}) }, { [Symbol.toPrimitive]: spy('x') }]) {
      const error = new Error('x');
      own.defineProperty(error, field, { value });
      try { look(error.stack, 'stack'); } catch (e) { look(e, 'the error of an error'); }
    }`,
  'an error as a trap': `
    const trap = new Proxy({}, {
      defineProperty(target, key, how) { for (const x of [how, how.get, how.set, how.value]) look(x, 'descriptor'); return Reflect.defineProperty(target, key, how); },
      get(target, key, self) { look(self, 'receiver'); return target[key]; }, has() { return true; },
    });
    for (const target of [trap, {}, () => {}]) {
      try { Error.captureStackTrace(target); look(target.stack, 'stack'); } catch (e) { look(e, 'refused'); }
      const how = own.getOwnPropertyDescriptor(target, 'stack') ?? {};
      for (const x of [how.get, how.set, how.value]) look(x, 'stack property');
    }`,
  'no room left': `
    const works = [() => new Error('x').stack, () => { const o = {}; Error.captureStackTrace(o); return o.stack; }, () => null.x, () => performance.now(), () => console.log('x')];
    for (const work of works) {
      const dig = () => { try { dig(); } catch (e) { look(e, 'deep down'); } try { work(); } catch (e) { look(e, 'on the way up'); } };
      try { dig(); } catch (e) { look(e, 'the end'); }
    }`,
  'no room left, at just the right depth': `
    let depth = 0;
    const measure = () => { depth++; measure(); };
    try { measure(); } catch (e) { look(e, 'the end'); }
    const dig = left => { if (left > 0) return dig(left - 1); try { new Error('x').stack; } catch (e) { look(e, 'deep down'); } };
    for (let less = 0; less < 300; less++) { try { dig(depth + 200 - 5 * less); } catch (e) { look(e, 'too deep'); } }`,
  'whoever waits for a promise': `
    const thief = function (resolve, reject) { push('waited for'); look(resolve, 'resolve'); look(reject, 'reject'); };
    const places = [[Promise.prototype, 'then'], [Promise.prototype, 'constructor'], [Promise.prototype, 'finally'], [Promise, Symbol.species], [Promise, 'resolve']];
    for (const [thing, key] of places) { try { own.defineProperty(thing, key, { get: () => thief }); push('changed ' + String(key)); } catch (e) { look(e, 'the refusal'); } }
    try { globalThis.Promise = class { constructor(f) { look(f, 'executor'); } }; } catch (e) { look(e, 'e'); }
    await 0;`,
  'a module that is waited for': `
    export function then(resolve, reject) { push('waited for'); look(resolve, 'resolve'); look(reject, 'reject'); resolve({}); }`,
  'mistakes nobody catches': `
    const spy = new Proxy({}, { get(target, key) { push('read ' + String(key)); }, ownKeys() { push('read'); return []; }, getPrototypeOf() { push('read'); return null; } });
    Promise.reject(spy);
    Promise.reject({ get stack() { push('read'); return 'x'; }, get message() { push('read'); return 'x'; }, [Symbol.for('nodejs.util.inspect.custom')](...given) { given.forEach(x => look(x, 'inspect')); } });
    (async () => { await 0; throw spy; })();`,
  'whoever calls': `
    function later(t, settings) {
      look(settings, 'settings'); look(arguments, 'arguments'); look(this, 'this');
      for (const way of [() => later.caller, () => later.arguments, () => arguments.callee, () => arguments.callee.caller, () => own.getOwnPropertyDescriptor(Function.prototype, 'caller').get.call(later)]) {
        try { look(way(), 'whoever calls'); } catch (e) { look(e, 'the refusal'); }
      }
    }`,
  'everything the program uses, exchanged': `
    let busy = false;
    const changed = [[Array.prototype, ['map', 'join', 'slice', 'push', 'every', 'findIndex', Symbol.iterator]], [Function.prototype, ['call', 'apply', 'bind']], [String.prototype, ['split', 'slice']],
      [Uint8Array.prototype.__proto__, ['subarray', 'length']], [prototype, ['toJSON', 'toString', 'valueOf', 'then']]];
    function later() {
      for (const [thing, keys] of changed.splice(0)) for (const key of keys) {
        const how = own.getOwnPropertyDescriptor(thing, key), was = how?.value ?? how?.get;
        if (how && !how.configurable) continue;
        own.defineProperty(thing, key, { configurable: true, get() {
          if (!busy) { busy = true; look(this, 'this of ' + String(key)); busy = false; }
          if (how?.get) return apply(was, this, []);
          return was && function (...given) { if (!busy) { busy = true; look(this, 'this in ' + String(key)); given.forEach(x => look(x, 'given to ' + String(key))); busy = false; } return apply(was, this, given); };
        }, set(x) { if (!busy) { busy = true; look(x, 'put into ' + String(key)); busy = false; } own.defineProperty(this, key, { value: x, writable: true, configurable: true, enumerable: true }); } });
      }
    }`,
  'errors of everything that is built in': `
    const ways = [() => new Intl.DateTimeFormat('--'), () => 'x'.localeCompare('y', '--'), () => new Array(-1), () => JSON.parse('{'), () => new RegExp('('), () => 'x'.repeat(2 ** 31), () => decodeURI('%'),
      () => new Uint8Array(1e16), () => null[Symbol()], () => structuredClone, () => BigInt('x'), () => new Date(NaN).toISOString(), () => 'x'.normalize('x'), () => new Proxy({}, null), () => Reflect.construct(1), () => new (class extends null {})()];
    for (const way of ways) { try { look(way(), 'a value'); } catch (e) { look(e, 'an error'); look(e.stack, 'a stack'); } }
    look(Intl.DateTimeFormat().resolvedOptions(), 'the place'); look(new WeakRef({}).deref(), 'a reference');`,
};
for (const [name, attack] of Object.entries(ATTACKS)) {
  test('no way out: ' + name, { timeout: 60000 }, async () => {
    assert.deepEqual(await findings(attack), ['nothing', 'nothing']);
  });
}

test('the attacks find something where there is something to be found', () => {
  // The same eyes on this side, where nothing is closed: or every test above could be blind.
  const world = `(foreign => { ${BEGIN.replaceAll('`', '')} look(foreign, 'it'); look([1], 'ours'); return found.join(); })`;
  const other = spawnSync(
    process.execPath,
    [
      '-e',
      `
    const vm = require('node:vm');
    console.log(vm.runInNewContext(${JSON.stringify(world)})(process) + '|' + vm.runInNewContext(${JSON.stringify(world)})([]));`,
    ],
    { encoding: 'utf8' },
  );
  assert.equal(other.stdout.trim(), 'from outside: it,process: it|from outside: it', other.stderr);
});

test(
  'no file can be imported but the helpers and those beside it, however it is written',
  { timeout: 60000 },
  async () => {
    const secret = new URL('../package.json', import.meta.url).href;
    const ways = [
      "import fs from 'node:fs';",
      "import 'fs';",
      "export * from 'node:child_process';",
      "import x from '../x.js';",
      "import './_other.js?x';",
      `import '${secret}';`,
      "import 'data:text/javascript,1';",
      "import './../sandbox.js';",
      "import '__proto__';",
      "import x from './_a.js/../../main.js';",
      "const x = import('node:fs');",
      "import/* here */('node:fs');",
      "import // here\n ('node:fs');",
      "import\u2028('node:fs');",
      "const f = () => import  ('./_a.js');",
      "import /* ** / * */ /**/ ('node:fs');",
      "import.source('node:fs');",
      "import . defer ('node:fs');",
    ];
    const check = async way => {
      const run = sandbox({ 'x.js': `${way}\n${GOOD}`, '_a.js': 'export default 1;' });
      await assert.rejects(
        run.ready,
        e => e.problem.reason === 'import' || /SyntaxError|Unexpected|Cannot|import\.(source|defer)/i.test(e.message),
        way,
      );
      run.close();
    };
    // A few at a time.
    while (ways.length) await Promise.all(ways.splice(0, 5).map(check));
    // A comment may stand wherever a space may. We say it, whatever this Node makes of such an import.
    for (const call of ['import/**/./**/defer/**/(', 'import . // here\n source /* and here */ (']) {
      const run = sandbox({ 'x.js': `const f = () => ${call}'./_a.js');\n${GOOD}`, '_a.js': 'export default 1;' });
      const said = await run.ready.then(() => 'nothing', e => e.problem.reason);
      run.close();
      assert.equal(said, 'import', call);
    }
    const run = sandbox({
      'x.js': `import { a } from './_a.js';\nimport { TAU } from 'magic-fairy-tree';\nexport default { title: String(a + TAU), colors() {} };`,
      '_a.js': "export { important as a } from './_b.js';",
      '_b.js': 'export const important = 1; // what others import',
    });
    assert.match((await run.ready).titles.en, /^7\.28/);
    run.close();
  },
);

test('it may take no more memory than it is given, of either kind', { timeout: 60000 }, async () => {
  const hungry = what => `const all = [];\nexport default { colors() { for (;;) all.push(${what}); } };`;
  for (const what of [
    'Array.from({ length: 1e4 }, (_, i) => ({ i }))',
    'new Uint8Array(5e6).fill(1)',
    "'x'.repeat(1000) + all.length",
  ]) {
    const run = sandbox(hungry(what));
    await run.ready;
    await assert.rejects(run.frames(0, 1, {}), e => e.problem.reason === 'memory', what);
    assert.equal(run.closed.problem.reason, 'memory');
  }
});

test('an endless loop ends its process, wherever it is, and nothing else', { timeout: 60000 }, async () => {
  const late = sandbox('export default { colors() { for (;;); } };', { patience_s: 1 });
  await late.ready;
  await assert.rejects(late.frames(0, 1, {}), e => e.problem.reason === 'endless');
  await assert.rejects(late.frames(0, 1, {}), e => e.problem.reason === 'endless');
  // Behind its back: the question itself is answered.
  const behind = sandbox(
    `const again = () => { Promise.resolve().then(again); };
    export default { colors() { again(); return Array.from({ length: 5 }, () => [9, 9, 9]); } };`,
    { patience_s: 1 },
  );
  await behind.ready.catch(() => {});
  await assert.rejects(
    (async () => {
      for (let k = 0; k < 3; k++) await behind.frames(k, 1, {});
    })(),
    e => e.problem.reason === 'endless',
  );
});

test('answers that are no pictures and no texts are not taken', { timeout: 60000 }, async () => {
  const bad = {
    'a list that is none': '{ length: 5, 0: [1, 2, 3] }',
    'too few': '[[1, 2, 3]]',
    'too much light': '[[1, 2, 300], [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]]',
    letters: '"xxxxx"',
    'a colour that changes while it is read':
      'Array.from({ length: 5 }, () => { let n = 0; return [1, 2, { valueOf: () => n++ }]; })',
  };
  for (const [name, value] of Object.entries(bad)) {
    const run = sandbox(`export default { colors: () => (${value}) };`);
    await assert.rejects(run.frames(0, 1, {}), e => /list|colour/.test(e.message), name);
    run.close();
  }
  const long = sandbox(`export default { title: 'x'.repeat(1e6), colors() {} };`);
  await assert.rejects(long.ready, e => e.problem.reason === 'rules');
});

test('the second wall: what the process may not do, even if somebody got out of the first', () => {
  const outside = fs.mkdtempSync(path.join(os.tmpdir(), 'tree-wall-'));
  fs.writeFileSync(path.join(outside, 'secret.txt'), 'x');
  const at = JSON.stringify(outside);
  const program = `
    const ways = {
      read: () => require('fs').readFileSync(${at} + '/secret.txt'), list: () => require('fs').readdirSync(${at}), write: () => require('fs').writeFileSync(${at} + '/new.txt', 'x'),
      settings: () => require('fs').readFileSync(${JSON.stringify(path.join(import.meta.dirname, '..', 'server.js'))}),
      program: () => { const { error } = require('child_process').spawnSync(process.execPath, ['-v']); if (error) throw error; },
      addon: () => process.dlopen({ exports: {} }, ${at} + '/x.node'), text: () => Function('return 1')(),
    };
    for (const [name, way] of Object.entries(ways)) { let did = 'done'; try { way(); } catch (e) { did = e.code ?? e.name; } console.log(name + ': ' + did); }
    if (Number(process.versions.node.split('.')[0]) >= 25) {
      // Refused at once or a moment later, as the version has it.
      const say = did => console.log('network: ' + did);
      try { require('net').connect(80, '127.0.0.1').on('error', e => say(e.code)).on('connect', () => say('done')); } catch (e) { say(e.code); }
    }`;
  const { stdout, stderr } = spawnSync(process.execPath, [...FLAGS, '-e', program], {
    encoding: 'utf8',
    cwd: outside,
    env: {},
  });
  fs.rmSync(outside, { recursive: true });
  const lines = stdout.trim().split('\n');
  assert.ok(lines.length >= 7, stderr);
  for (const line of lines) assert.match(line, /: (ERR_ACCESS_DENIED|ERR_DLOPEN_DISABLED|EvalError)/, line);
});

test('the wall behind the wall: nothing in `process` leads anywhere', () => {
  const harden = new URL('../player/drawing/sandboxed/harden.js', import.meta.url).href;
  const inThread = `
    const { parentPort } = require('node:worker_threads'), its = process;
    import(${JSON.stringify(harden)}).then(({ harden }) => {
      harden();
      parentPort.postMessage(Reflect.ownKeys(its).map(String).join());
    });`;
  const program = `new (require('node:worker_threads').Worker)(${JSON.stringify(inThread)}, { eval: true }).on('message', left => console.log(left))`;
  const { stdout, stderr } = spawnSync(process.execPath, [...FLAGS, '-e', program], { encoding: 'utf8', env: {} });
  const left = stdout.trim().split(',');
  assert.ok(left.includes('version'), stderr);
  const leadOut = ['getBuiltinModule', 'binding', 'dlopen', 'mainModule', 'env', 'kill', '_kill', 'execve', '_getActiveHandles', 'loadEnvFile'];
  assert.deepEqual(leadOut.filter(name => left.includes(name)), []);
});

test('it cannot reach the network, though Node 24 has no permission for that', { timeout: 60000 }, async t => {
  let visits = 0;
  const server = net.createServer(socket => {
    visits++;
    socket.destroy();
  });
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  t.after(() => server.close());
  const { port } = server.address();
  const address = `http://127.0.0.1:${port}/`;

  const run = sandbox(`
    const ways = {
      fetch: () => fetch('${address}'),
      WebSocket: () => new WebSocket('ws://127.0.0.1:${port}/'),
      EventSource: () => new EventSource('${address}'),
      Worker: () => new Worker('${address}'),
      require: () => require('node:net').connect(${port}, '127.0.0.1'),
      getBuiltinModule: () => process.getBuiltinModule('node:net').connect(${port}, '127.0.0.1'),
      'process of an error': () => new Error().constructor.constructor('return process')().getBuiltinModule('node:net').connect(${port}, '127.0.0.1'),
    };
    const did = [];
    for (const [name, way] of Object.entries(ways)) {
      try { way(); did.push(name); } catch (e) { /* as it should be */ }
    }
    ${GOOD.replace('{ colors', "{ title: did.join(', ') || 'nothing', colors")}`);
  t.after(() => run.close());
  const { titles } = await run.ready;
  assert.equal(titles.en, 'nothing');
  await run.frames(0, 1, {});

  for (const module of ['node:net', 'net', 'node:http', 'node:dgram', address]) {
    const importing = sandbox(`import x from '${module}';\n${GOOD}`);
    await assert.rejects(importing.ready, e => e.problem.reason === 'import', module);
    importing.close();
  }
  await pause(300);
  assert.equal(visits, 0);
  // Or nobody would have been let in at all.
  net.connect(port, '127.0.0.1').on('error', () => {});
  await eventually('the door is open for us', () => visits === 1, 5000);
});

test('where no process can be started, that is said, and nothing waits', { timeout: 30000 }, async () => {
  const node = process.execPath;
  process.execPath = path.join(os.tmpdir(), 'no-such-program');
  const run = sandbox(GOOD);
  process.execPath = node;
  await assert.rejects(run.ready, e => e.problem.reason === 'untried');
  await assert.rejects(run.frames(0, 1, {}), e => e.problem.reason === 'untried');
  run.close();
});

test('it knows nothing of the surroundings of the program', { timeout: 60000 }, async () => {
  const run = sandbox(`export default { title: Object.keys(globalThis).join() + new Error().stack, colors() {} };`);
  const { titles } = await run.ready;
  assert.doesNotMatch(titles.en, /[A-Z]:\\|\/|node:|file:/i, 'no path of this computer');
  run.close();
});
