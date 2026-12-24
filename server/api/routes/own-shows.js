/* What somebody made: groups, profiles, recipes, and the videos of their cards. */
import { find } from '../../shows/catalogue.js';
import { saveClip } from '../../shows/clips.js';
import { need, withBytes } from '../../lib/http.js';

const LARGEST_VIDEO = 50e6;

export async function ownShows(app, { home, state, saved, filmFolder }) {
  app.post('/favourite', async ({ body: { id, on, group }, tree }) => {
    need(home.own.star(id, on, group), 400, 'unknown effect or group');
    return state(tree);
  });
  app.post('/group', async ({ body, tree }) => {
    const id = home.own.book.saveGroup(body);
    need(id, 400, 'a group needs a name and known shows');
    return saved(tree, id);
  });
  app.post('/profile', async ({ body, tree }) => {
    const id = home.own.saveProfile(body);
    need(id, 400, 'a profile needs a name and a known effect');
    return saved(tree, id);
  });
  app.post('/recipe', async ({ body, tree }) => {
    const id = home.own.saveRecipe(body);
    need(id, 400, 'not a good recipe');
    return saved(tree, id);
  });
  app.post('/remove', async ({ body: { id }, tree }) => {
    need(home.own.remove(id), 400, 'nothing to remove');
    return state(tree);
  });
  app.register(withBytes(bytes => bytes.post('/clip', { bodyLimit: LARGEST_VIDEO }, async (request, reply) => {
    const { id } = request.query, sent = { req: request.raw, res: reply.raw };
    if (home.own.has(id)) return home.own.saveClip(sent, id);
    need(find(id), 400, 'unknown effect');
    // The clips that come with the program are filmed by its developers (tools/record-clips.js).
    need(filmFolder, 403, 'start the server with --film for that');
    return saveClip(sent, id, filmFolder);
  })));
}
