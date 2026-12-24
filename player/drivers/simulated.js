/* Lights that are not there: every frame is accepted and forgotten. It plays
 * until real lights are set up, and in the tests.
 */
export default {
  id: 'simulated',
  name: 'Simulated string',
  settings: [{ key: 'leds', label: 'Number of LEDs' }],
  async discover() { return []; },
  async open({ leds = 200 }) {
    return {
      leds,
      fps: 30,
      async start() {},
      paint() {},
      async stop() {},
      async health() { return { ok: true, detail: '' }; },
      close() {},
    };
  },
};
