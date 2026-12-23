/* A made-up driver for the tests, with a mistake that one of somebody's own may have: in the first two players
 * start() waits for an answer that never comes. The file `diary` counts them.
 */
import fs from 'node:fs';

const isPlayer = !!process.send;

export default {
  id: 'slow_starter',
  name: 'Never ready at first',
  settings: [{ key: 'diary', label: 'File', required: true }],
  discover: async () => [],
  open: async ({ diary }) => ({
    leds: 10,
    fps: 30,
    async start() {
      if (!isPlayer) return;
      fs.appendFileSync(diary, 'x');
      if (fs.readFileSync(diary, 'utf8').length <= 2) await new Promise(() => {});
    },
    paint() {},
    async stop() {},
    health: async () => ({ ok: true, detail: '' }),
    close() {},
  }),
};
