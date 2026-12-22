/* A made-up driver for the tests: lights that need a login and know only the
 * newest one, as Twinkly does. The supervisor's string logs in, inside health();
 * the player's gets that login through adopt() and never makes one of its own.
 */
import dgram from 'node:dgram';

export default {
  id: 'one_login',
  name: 'One login at a time',
  settings: [{ key: 'port', label: 'Port', required: true }],
  async discover() {
    return [];
  },
  async open({ port }) {
    const sock = dgram.createSocket('udp4');
    sock.on('error', () => {});
    let login = null;
    let hear = null;
    sock.on('message', raw => hear?.(JSON.parse(raw)));
    const say = message => sock.send(JSON.stringify(message), port, '127.0.0.1', () => {});
    const ask = (message, timeout) =>
      new Promise(resolve => {
        const timer = setTimeout(resolve, timeout, null);
        hear = answer => {
          clearTimeout(timer);
          resolve(answer);
        };
        say(message);
      });
    return {
      leds: 10,
      fps: 30,
      async start() {},
      paint(frame) {
        if (login) say({ login, frame: Buffer.from(frame).toString('hex') });
      },
      async stop() {},
      async health({ timeout = 1000 } = {}) {
        let answer = await ask({ ask: 'mode', login }, timeout);
        if (answer && !answer.known) {
          login = (await ask({ ask: 'login' }, timeout))?.login ?? null;
          answer = login && { live: false };
        }
        if (!answer) return { ok: false, detail: 'no answer' };
        return { ok: true, detail: '', ready: answer.live, session: login };
      },
      adopt(session) {
        login = session;
      },
      close() {
        sock.close();
      },
    };
  },
};
