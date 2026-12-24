/* Which loop of a program never ends. */
import { patched } from './source.js';
import { all, children, lineOf, parse } from './syntax.js';

const LOOPS = ['ForStatement', 'WhileStatement', 'DoStatement'];
/* One second after a picture was begun it is clear that something does not end.
 * But which loop? Several may be going round, one inside the other. So all that
 * still turn are counted for a moment: the one that turns least is the outermost. */
const COUNTER = `const __turn = (() => {
  let began = 0, last = 0, counts = {}, n = 0;
  const now = () => Date.now();
  return line => {
    if (++n % 64 && !counts.on) return;
    const t = now();
    if (t - last > 200 && !counts.on) began = t;
    last = t;
    if (t - began < 1000) return;
    if (!counts.on) counts.on = t;
    counts[line] = (counts[line] ?? 0) + 1;
    if (t - counts.on <= 300) return;
    delete counts.on;
    const turning = Object.entries(counts).filter(([, c]) => c > 1).sort((a, b) => a[1] - b[1]);
    throw Object.assign(new Error('endless'), { loop: Number(turning[0]?.[0] ?? line) });
  };
})(); `.replace(/\n */g, ' '); // on one line, or the lines of the program would move
/** The same program, but a loop that does not end throws { loop: its line }. Every line stays where it was. */
export function countingLoops(text) {
  const changes = [];
  for (const node of all(parse(text))) {
    if (!LOOPS.includes(node.name)) continue;
    const line = lineOf(text, node);
    const body = node.name === 'DoStatement' ? children(node)[1] : node.lastChild;
    if (!body || body.name === '⚠') continue;
    if (body.name === 'Block') changes.push({ from: body.from + 1, insert: ` __turn(${line});` });
    else changes.push({ from: body.from, insert: `{ __turn(${line}); ` }, { from: body.to, insert: ' }' });
  }
  return COUNTER + patched(text, changes);
}
