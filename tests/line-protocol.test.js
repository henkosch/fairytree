/* Questions to a process that nobody trusts, and its answers (player/drawing/line-protocol.js),
 * with a made-up process that says exactly what the test wants. */
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import test from 'node:test';
import { openLineProtocol } from '../player/drawing/line-protocol.js';
import { settled } from './help/wait.js';

const LIMITS = { patience_s: 30, longest: 100 };

/** { questions, says, ends, ask }: `says` is one piece of output, `ends` the reasons that were given for the end. */
function open(t) {
  const child = Object.assign(new EventEmitter(), {
    pid: 1,
    stdin: new PassThrough(),
    stdout: new PassThrough(),
    kill() {},
  });
  const ends = [];
  const questions = openLineProtocol(child, reason => ends.push(reason));
  t.after(() => questions.end('closed'));
  /** What became of a question: its answer, or why there is none. */
  const ask = async () => {
    try {
      return await questions.ask({}, LIMITS);
    } catch (error) {
      return error.message;
    }
  };
  return { questions, ends, ask, says: text => child.stdout.write(text) };
}

test('an answer may come in pieces', async t => {
  const { says, ask, ends } = open(t);
  const answer = ask();
  await settled();
  says('{"told"');
  await settled();
  says(':"yes"}\n');
  assert.deepEqual(await answer, { told: 'yes' });
  assert.deepEqual(ends, []);
});

test('an answer that comes together with the end is not delivered', async t => {
  const { says, ask, ends } = open(t);
  const answer = ask();
  await settled();
  says('{"end":"memory"}\n{"told":"too late"}\n');
  assert.equal(await answer, 'memory');
  assert.deepEqual(ends, ['memory']);
  assert.equal(await ask(), 'over', 'and nobody can ask any more');
});

test('nor one that was still in the pipe when we ended it', async t => {
  const { questions, says, ask, ends } = open(t);
  const answer = ask();
  await settled();
  questions.end('closed');
  says('{"told":"too late"}\n');
  assert.equal(await answer, 'closed');
  await settled();
  assert.deepEqual(ends, ['closed']);
});

test('an answer nobody asked for ends it, also right behind one that was asked for', async t => {
  const { says, ask, ends } = open(t);
  const first = ask();
  const second = ask();
  await settled();
  says('{"told":"one"}\n{"told":"two"}\n');
  assert.deepEqual(await first, { told: 'one' });
  assert.equal(await second, 'over', 'the second question was not asked yet');
  assert.deepEqual(ends, ['rules']);
});

test('an answer that is too long ends it, and what came with it is not delivered', async t => {
  const { says, ask, ends } = open(t);
  const answer = ask();
  await settled();
  says(`{"told":"short"}\n{"told":"${'x'.repeat(500)}"}\n`);
  assert.equal(await answer, 'rules');
  assert.deepEqual(ends, ['rules']);
});
