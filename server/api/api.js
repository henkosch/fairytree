/* What the page can ask (docs/api/openapi.json, docs/contracts/http.md). The routes are in routes/, a file for each
 * topic: there is only what a request does and what it is answered, and whoever does it is in trees/home.js,
 * shows/own-shows.js, playback/play-on-trees.js and playback/show-selection.js. What a request may contain is in the
 * file of the same name in schemas/.
 *
 * Every route gets, besides what Fastify gives it: `tree`, the one the request is about; `targets`, that one or all of
 * them; and `isEncrypted`, whether the browser came over https.
 */
import { schemaValidator } from './schema-validation.js';
import { FIRST_TREE } from '../trees/home.js';
import { Refused, need } from '../lib/http.js';
import { homeAssistant } from './routes/home-assistant.js';
import { lightShows } from './routes/light-shows.js';
import { eventChannel } from './routes/event-channel.js';
import { live } from './routes/live.js';
import { music } from './routes/music.js';
import { ownShows } from './routes/own-shows.js';
import { playing } from './routes/playing.js';
import { scan } from './routes/scan.js';
import { security } from './routes/security.js';
import { service } from './routes/service.js';
import { settingsFile } from './routes/settings-file.js';
import { setup } from './routes/setup.js';
import { timetable } from './routes/timetable.js';
import { trees } from './routes/trees.js';
import { requests } from './schemas/index.js';

const ABOUT_TREES = [service, playing, timetable, music, eventChannel, live, lightShows, ownShows, trees, setup, scan];
/** They have nothing to do with the trees, or open the home anew themselves (trees/reloadable-home.js). */
const APART = [security, homeAssistant, settingsFile];

/** Gives each route the schema of its name. What it is answered is not checked here: that would leave out without a
 * word what nobody has described. The tests look at it. Bytes and the token in a header are for the route itself. */
function useSchemas(app) {
  app.setValidatorCompiler(schemaValidator);
  app.addHook('onRoute', route => {
    const name = `${route.method} ${route.url}`;
    if (!requests[name]) throw new Error(`${name} has no schema in server/api/schemas`);
    const { response, headers, body, ...asked } = requests[name];
    route.schema = body && !body.content ? { ...asked, body } : asked;
  });
}
/** Finds the tree a request is about. Not before all of its body is there: that may take a minute. Without a word about
 * it the first tree is meant; with `all`, the others too. */
export function findTrees(app, home) {
  for (const name of ['tree', 'targets']) app.decorateRequest(name, null);
  app.addHook('preValidation', async request => {
    const { query } = request, tree = home.treeOf(query.tree ?? FIRST_TREE);
    if (!tree) request.raw.resume();
    need(tree, 404, 'unknown tree');
    Object.assign(request, { tree, targets: 'all' in query ? home.trees() : [tree] });
    request.body ??= {};
  });
}
/** Settings may be restored while a request is under way. Then whatever it changed is gone, and nobody may be told
 * that it was done, nor that the disk is to blame. What a route itself refuses is still so. */
export function holdToOneHome(app, home) {
  app.decorateRequest('own', null);
  app.addHook('preHandler', async request => {
    request.own = home.own;              // another home has others
  });
  const isTooLate = ({ method, own }) => method === 'POST' && own !== null && home.own !== own;
  const tooLate = () => new Refused(409, 'changed meanwhile');
  app.addHook('preSerialization', async (request, { statusCode }) => {
    if (statusCode === 200 && isTooLate(request)) throw tooLate();
  });
  // What is thrown here goes on to the handler of all requests (web-server.js).
  app.setErrorHandler((error, request) => {
    throw !(error instanceof Refused) && isTooLate(request) ? tooLate() : error;
  });
}

/**
 * home, store   trees/reloadable-home.js, storage/store.js
 * player        what plays on the lights (docs/architecture/player-api.md)
 * version, page of the program, and of its page (page-version.js)
 * plays         whether the lights are played from here
 * link          the connection to Home Assistant (home-assistant/link.js)
 * filmFolder    where the clips of the built-in effects go; null: nobody films them now
 *
 * Returns the routes as a plugin of Fastify (web-server.js).
 */
export function openApi({ page, ...about }) {
  const { home, store, version, plays } = about;
  /** For the page: all trees, also those that could not be opened. */
  function aboutTree({ id, name = '' }) {
    const tree = home.treeOf(id);
    if (!tree) return { id, name, real: false, timetable: false, failed: true };
    const strings = tree.strings();
    return {
      id, name,
      strings: strings.length,
      leds: strings.reduce((sum, string) => sum + (string.leds || 0), 0),
      real: strings.some(string => string.driver !== 'simulated'),
      timetable: tree.hasTimetable(),
    };
  }
  /** What the page is told about a tree. With one tree there is no word about others. */
  function state(tree) {
    const listed = home.listed();
    return {
      version, page,
      ...tree.state(),
      light_show: home.lightShows.on(tree),
      flashing: home.mayFlash(),
      fps: home.fps(),
      ...home.own.state(tree.playing()?.effect),
      players: plays,
      password: !!store.read('settings').password,
      home_assistant: process.env.TREE_HOME_ASSISTANT || null,
      clips: home.own.clips(),
      ...(listed.length > 1 && { tree: tree.id, trees: listed.map(aboutTree) }),
    };
  }
  /** After a request that made something: its id, and the state. */
  const saved = (tree, id) => ({ ...state(tree), saved: id });

  return async app => {
    useSchemas(app);
    findTrees(app, home);
    for (const topic of APART) app.register(topic, { ...about, state });
    app.register(async aboutTrees => {
      holdToOneHome(aboutTrees, home);
      for (const topic of ABOUT_TREES) aboutTrees.register(topic, { ...about, state, saved });
    });
  };
}
