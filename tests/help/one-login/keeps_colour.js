/* A made-up driver for the tests: lights that can be given a colour of their own, but cannot be switched off. They
 * say nothing; what they are told goes to a port of the test, as JSON.
 */
import dgram from 'node:dgram';

export default {
  id: 'keeps_colour',
  name: 'Keeps a colour',
  settings: [{ key: 'port', label: 'Port', required: true }],
  async discover() {
    return [];
  },
  async open({ port }) {
    const sock = dgram.createSocket('udp4');
    sock.on('error', () => {});
    const say = message => new Promise(done => sock.send(JSON.stringify(message), port, '127.0.0.1', done));
    return {
      leds: 200,
      fps: 30,
      async start() {},
      paint(frame) {
        say({ light: frame.reduce((sum, value) => sum + value, 0) });
      },
      setOwnColour: colour => say({ own: colour }),
      stop: () => say({ stop: true }),
      async health() {
        return { ok: true, detail: '' };
      },
      close: () => sock.close(),
    };
  },
};
