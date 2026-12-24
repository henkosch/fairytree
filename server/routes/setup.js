/* Which lights hang on the tree. What is done is in ../setup.js, one for each tree. */
import { byItself } from '../by-schema.js';

export async function setup(app) {
  app.get('/setup', async ({ tree }) => tree.setup.look());
  app.post('/setup', byItself, async ({ tree, body }) => tree.setup.save(body));
  app.get('/setup/maps', async ({ tree }) => tree.setup.whoKnows());
  app.post('/setup/maps', async ({ tree, body }) => tree.setup.takeMaps(body));
  app.post('/setup/search', async ({ tree, body: { address } }) => tree.setup.search(address));
  app.post('/setup/blink', byItself, async ({ tree, body }) => tree.setup.blink(body));
}
