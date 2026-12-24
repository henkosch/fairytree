/* A file that is sent to the page is closed again, also when the page has gone meanwhile. */
import assert from 'node:assert/strict';
import { Writable } from 'node:stream';
import test from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import { sendFile } from '../server/lib/http.js';

/** Somebody who asks for a file. The bytes are thrown away. */
function visitor() {
  const res = new Writable({ write: (bytes, encoding, done) => done() });
  res.writeHead = status => {
    res.status = status;
  };
  return res;
}
const askFor = res => sendFile({ headers: {} }, res, import.meta.filename);

test('no file stays open, whether whoever asked for it is still there or not', async t => {
  setFlagsFromString('--expose-gc');
  const collectGarbage = runInNewContext('gc');
  const warnings = [];
  const note = ({ message }) => warnings.push(message);
  process.on('warning', note);
  t.after(() => process.off('warning', note));

  const patient = visitor();
  await askFor(patient);
  assert.equal(patient.status, 200);
  for (let i = 0; i < 20; i++) {
    const gone = visitor();
    gone.destroy();
    await askFor(gone);
  }
  // Node tells of a file that nobody closed when it clears it away.
  for (let i = 0; i < 3; i++) {
    await sleep(20);
    collectGarbage();
  }
  await sleep(20);
  assert.deepEqual(warnings, []);
});
