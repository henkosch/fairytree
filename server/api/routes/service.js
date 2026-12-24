/* How things are, for the page and for whoever looks after the program. */
import os from 'node:os';
import { recentLog } from '../../../shared/node/log.js';

export async function service(app, { state, version }) {
  app.get('/state', async ({ tree }) => state(tree));
  app.get('/layout', async ({ tree }) => tree.layout());
  /** For a bug report. */
  app.get('/log', async () => {
    const system = `${os.type()} ${os.release()} ${os.arch()}`;
    return `version ${version}, Node ${process.version}, ${system}\n\n${recentLog()}`;
  });
}
