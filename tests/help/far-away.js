/* A way to a server that leads through the internet: every request takes a while, never
 * the same, and now and then one takes very long or is lost. For the tests of what has to
 * go on evenly all the same.
 */
import http from 'node:http';

/** Stands before the server at `port`. `delay()` is how many milliseconds the next request takes to get there, half as
 * long the answer back; null: it is lost. Resolves to { url, close }. */
export async function openFarAway(port, delay) {
  const later = (ms, go) => setTimeout(go, ms).unref();
  const relay = http.createServer(async (req, res) => {
    const pieces = [];
    for await (const piece of req) pieces.push(piece);
    const takes = delay(req);
    if (takes === null) return;
    later(takes, () => {
      const { method, url, headers } = req;
      const there = http.request({ port, host: '127.0.0.1', method, path: url, headers }, answer => {
        later(takes / 2, () => {
          res.writeHead(answer.statusCode, answer.headers);
          answer.pipe(res);
        });
      });
      there.on('error', () => res.destroy());
      there.end(Buffer.concat(pieces));
    });
  });
  await new Promise(done => relay.listen(0, '127.0.0.1', done));
  return {
    url: `http://localhost:${relay.address().port}/`,
    close: () => {
      relay.closeAllConnections();
      relay.close();
    },
  };
}
