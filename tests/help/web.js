/* The web server for one test, in this process: with app.inject() of Fastify it gets requests without a network
 * (https://fastify.dev/docs/latest/Guides/Testing/). */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import './pretended-home.js';
import { openPlayer } from '../../player/index.js';
import { openApi } from '../../server/api/api.js';
import { openLink } from '../../server/home-assistant/link.js';
import { openReloadableHome } from '../../server/trees/reloadable-home.js';
import { openWebServer } from '../../server/api/web-server.js';
import { openStore } from '../../server/storage/store.js';

const ROOT = path.join(import.meta.dirname, '..', '..');

/** With a home in which nothing is played. `also(api)` adds routes to those of the page. Resolves to { web, home, store },
 * all closed after the test. */
export async function openWeb(t, { also = () => {} } = {}) {
  const store = openStore(fs.mkdtempSync(path.join(os.tmpdir(), 'tree-web-')));
  const player = openPlayer({ onEvent() {} }), about = { version: '1.0.0', plays: false, player };
  const home = openReloadableHome(store, about), link = openLink({ home, store, ...about });
  const ours = openApi({ home, store, link, page: '', filmFolder: null, ...about });
  async function api(app) {
    await ours(app);
    also(app);
  }
  const web = openWebServer({ store, home, api, root: ROOT });
  t.after(async () => {
    await web.close();
    await home.close();
    fs.rmSync(store.pathOf('.'), { recursive: true, force: true, maxRetries: 10 });
  });
  await web.ready();
  return { web, home, store };
}
