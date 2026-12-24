/* Something at the address of the lights that answers without an end: a driver reads so much of it as lights could
 * say, and then has enough. */
import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import { freePorts } from './help/pretended-lights.js';
import twinkly from '../player/drivers/twinkly.js';
import wled from '../player/drivers/wled.js';

const AT = '127.0.0.9';
const [web, other, another] = await freePorts(3);
process.env.WLED_PORTS = [other, web, another].join();
process.env.TWINKLY_PORTS = [web, other, another].join();

test('an answer that does not end is given up on long before its time is over', { timeout: 60000 }, async t => {
  const piece = 'x'.repeat(10000);
  let said = 0;
  const server = http.createServer((request, answer) => {
    const say = () => {
      if (answer.destroyed) return;
      said += piece.length;
      answer.write(piece, () => setTimeout(say, 1));
    };
    say();
  });
  await new Promise(done => server.listen(web, AT, done));
  t.after(() => {
    server.close();
    server.closeAllConnections();
  });
  for (const driver of [wled, twinkly]) {
    said = 0;
    const began = performance.now();
    assert.deepEqual(await driver.discover({ address: AT, timeout: 20000 }), [], driver.id);
    assert.ok(performance.now() - began < 10000, `${driver.id} took ${performance.now() - began} ms`);
    assert.ok(said < 2e6, `${driver.id} was told ${said} letters`);
  }
});
