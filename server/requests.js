/* Every request comes in here: first whether whoever asks may ask at all
 * (guard.js, sign-in.js), then it is something the page asks (api.js), or a file.
 */
import path from 'node:path';
import { log } from '../shared/node/log.js';
import { FIRST_TREE } from './home.js';
import {
  HEADERS, PAGE, SANDBOX, SANDBOX_POLICY, isAboutHealth, isEncrypted, isFromHomeAssistant, isPublic, mayAskMore, refusal,
} from './guard.js';
import { Refused, failed, isNamedSo, respond, send, sendFile, takesBytes } from './http.js';
import { isSignedIn } from './password.js';
import { damagedPage, openSignIn, signInPage } from './sign-in.js';

const API = '/api/', OWN_CLIPS = '/own-clips/';
// Our files have plain names only: nothing here leads out of the folder.
const isPlainPath = address => /^(\/[\w-][\w.-]*)*\/?$/.test(address);
/** At the top, where the page itself is. */
const isPage = address => /^\/[^/]*$/.test(address);

/**
 * store, home   store.js, home.js
 * handlerOf     finds who answers a request of the page (api.js)
 * root          the folder of the program: which files of it the page is made of says guard.js
 * Returns the function that answers a request.
 */
export function openRequests({ store, home, handlerOf, root }) {
  const signIn = openSignIn();
  let isDamaged = false;                 // the settings, when they were last read
  /** The settings, or an error to be told if nobody can read them. They are read at every request,
   * so a password set from the command line counts at once. */
  function readSettings() {
    try {
      const settings = store.read('settings');
      isDamaged = false;
      return { settings };
    } catch (e) {
      if (!isDamaged) log(e.message);
      isDamaged = true;
      return { trouble: e.message };
    }
  }

  async function answer(req, res) {
    for (const [name, value] of Object.entries(HEADERS)) res.setHeader(name, value);
    const url = URL.canParse(req.url, 'http://local') ? new URL(req.url, 'http://local') : null;
    if (!url) return send(res, 400, { error: 'address' });
    const address = url.pathname;
    if (address === SANDBOX) res.setHeader('Content-Security-Policy', SANDBOX_POLICY);

    const { settings, trouble } = readSettings();
    if (isAboutHealth(req, address)) return send(res, trouble ? 503 : 200, { ok: !trouble });
    if (!mayAskMore(req)) {
      res.setHeader('Connection', 'close');
      return send(res, 403, { error: 'open the page in Home Assistant' });
    }
    if (trouble) return sayDamaged(req, res, address, trouble);
    const refused = refusal(req, address, settings.names);
    if (refused) {
      res.setHeader('Connection', 'close');            // whatever else it wanted to send
      return send(res, refused[0], { error: refused[1] });
    }
    const encrypted = isEncrypted(req, settings.names);
    if (address === '/sign-in' && req.method === 'POST') return signIn(req, res, settings.password, encrypted);
    const mayEnter = isPublic(address) || isFromHomeAssistant(req) || isSignedIn(req, settings.password);
    if (!mayEnter) {
      return isPage(address) ? signInPage(req, res) : send(res, 401, { error: 'sign in first' });
    }
    if (address === '/sign-in') {
      res.writeHead(303, { Location: './' });
      return res.end();
    }
    return address.startsWith(API) ? respond(req, res, () => find(req, url, encrypted)) : sendPart(req, res, address);
  }

  /** Nobody knows whether there is a password, so nobody comes in. */
  function sayDamaged(req, res, address, trouble) {
    if (address.startsWith(API)) return send(res, 503, { error: trouble });
    // The page that says so has a picture and a style.
    const isPart = isPublic(address) && isPlainPath(address) && /\.(css|svg)$/.test(address);
    return isPart ? sendFile(req, res, path.join(root, address)) : damagedPage(req, res);
  }
  /** Who answers a request of the page, by what there is now: { handler, about }. */
  async function find(req, url, encrypted) {
    const request = `${req.method} ${url.pathname.slice(API.length)}`;
    // Without a word about it the first tree is meant; with `all`, the others too.
    const tree = home.treeOf(url.searchParams.get('tree') ?? FIRST_TREE);
    if (!tree) {
      req.resume();
      throw new Refused(404, 'unknown tree');
    }
    const handler = await handlerOf(request, tree);
    if (!handler) throw new Refused(404, 'unknown');
    const targets = url.searchParams.has('all') ? home.trees() : [tree];
    const isApart = req.method === 'GET' || handler.outsideHome;
    return { handler: isApart ? handler : inOneHome(handler), about: { url, tree, targets, encrypted } };
  }
  /** Settings may be restored while a request is under way. Then whatever it changed is gone, and nobody may be told
   * that it was done. */
  function inOneHome(handler) {
    const checked = async request => {
      const { own } = home;              // another home has others
      const said = await handler(request);
      if (home.own !== own) throw new Refused(409, 'changed meanwhile');
      return said;
    };
    return handler.takesBytes ? takesBytes(checked) : checked;
  }
  /** A file of the page, a clip of somebody's own show, or a file of an own effect as it was tried. */
  function sendPart(req, res, address) {
    if (req.method !== 'GET') return send(res, 405, { error: 'method' });
    const notFound = () => send(res, 404, 'not found', 'text/plain');
    if (!isPlainPath(address)) return notFound();
    const sendFrom = async (folder, file) => (
      await isNamedSo(folder, file) ? sendFile(req, res, path.join(folder, file)) : notFound()
    );
    if (address.startsWith(OWN_CLIPS)) return sendFrom(store.pathOf('clips'), address.slice(OWN_CLIPS.length));
    const [, version, name] = /^\/own-effects\/(\w+)\/([\w-]+\.js)$/.exec(address) ?? [];
    if (!name) {
      if (address === '/' || address === '/index.html') return sendFrom(root, PAGE);
      return isPublic(address) ? sendFrom(root, address) : notFound();
    }
    const text = home.own.effects.text(version, name);
    // As a text and not as a program: the page may only run it in its closed box.
    return text === undefined ? notFound() : send(res, 200, text, 'text/plain; charset=utf-8');
  }

  return (req, res) => {
    res.on('error', () => {});
    answer(req, res).catch(e => failed(res, e));
  };
}
