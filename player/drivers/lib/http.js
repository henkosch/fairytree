/* One question by HTTP to a small controller on the network. */
import http from 'node:http';

const LONGEST_ANSWER = 256 * 1024;       // letters; a usual one has a few thousand, the map of 2000 LEDs 150 thousand

/** Resolves to { status, text }. An error if there is no answer in `timeout` milliseconds, or one that does not end:
 * whoever has the address may be something else than lights. Not with fetch(): on Windows a program that ends soon
 * after it may crash, and giving the lights back is the last thing a player does. */
export function askByHttp({ address, port, path, method = 'GET', headers, body, timeout }) {
  return new Promise((resolve, reject) => {
    const options = {
      host: address, port, path, method, headers,
      agent: false,                      // no connection is kept: so small a computer has few of them to give away
      signal: AbortSignal.timeout(Math.max(1, Math.round(timeout))),
    };
    const asked = http.request(options, answer => {
      let text = '';
      answer.setEncoding('utf8');
      answer.on('data', piece => {
        text += piece;
        if (text.length > LONGEST_ANSWER) asked.destroy(new Error('the answer does not end'));
      });
      answer.on('end', () => resolve({ status: answer.statusCode, text }));
      answer.on('error', reject);
      answer.on('close', () => reject(new Error('the answer broke off')));       // after `end` this changes nothing
    });
    asked.on('error', reject);
    asked.end(body);
  });
}
