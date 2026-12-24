/* Every request comes in here: first whether whoever asks may ask at all
 * (guard.js, sign-in.js), then it is something the page asks (api.js), or a file.
 *
 * The web server is Fastify (https://fastify.dev/docs/latest/). What holds for all requests stands here as hooks, and
 * what a request asks is a route.
 */
import path from 'node:path';
import Fastify from 'fastify';
import { log } from '../../shared/node/log.js';
import { refusalFor } from './schema-validation.js';
import {
  HEADERS, PAGE, SANDBOX, SANDBOX_POLICY, isAboutHealth, isEncrypted, isFromHomeAssistant, isPublic, mayAskMore, refusal,
} from './guard.js';
import { Refused, isNamedSo, need, sendFile } from '../lib/http.js';
import { isSignedIn } from './password.js';
import { damagedPage, openSignIn, signInPage } from './sign-in.js';
import { NotSaved } from '../storage/store.js';

const API = '/api', OWN_CLIPS = '/own-clips/';
/** Bytes of a body. Everything is small JSON, but for the routes that say otherwise. */
const LARGEST = 0.1e6;
/** A long video over a weak Wi-Fi takes its time. */
const LONGEST_REQUEST_MS = 3600e3;
// Our files have plain names only: nothing here leads out of the folder.
const isPlainPath = address => /^(\/[\w-][\w.-]*)*\/?$/.test(address);
/** At the top, where the page itself is. */
const isPage = address => /^\/[^/]*$/.test(address);
const isOfApi = address => address.startsWith(`${API}/`);

/** The address a request goes by, without ways up and back: the guard and the routes have to mean the same. */
function straightened({ url }) {
  if (!URL.canParse(url, 'http://local')) return '/%';             // that is none for Fastify either
  const { pathname, search } = new URL(url, 'http://local');
  return pathname + search;
}

// ------------------------------------------------------------ what is sent
const NO_OBJECT = new Refused(400, 'the body must be a JSON object');
/** What Fastify finds wrong with a body before anybody looks into it. */
const OF_BODIES = { 400: NO_OBJECT.message, 413: 'too large', 415: 'send JSON' };

/** A JSON object, and nothing else. No body at all is {}. */
function takeJson(app) {
  // What would get into the prototypes of objects is left out.
  const parse = app.getDefaultJsonParser('remove', 'remove');
  app.removeAllContentTypeParsers();
  app.addContentTypeParser('application/json', { parseAs: 'string' }, (request, text, done) => {
    parse(request, text || '{}', (error, body) => {
      const isObject = !!body && typeof body === 'object' && !Array.isArray(body);
      done(isObject ? null : NO_OBJECT, body);
    });
  });
}

/** The status and the answer for what went wrong. Whatever it is, it ends there: the tree goes on. */
function answerFor(error, schema) {
  if (error instanceof Refused) return [error.status, { error: error.message, ...error.more }];
  if (error.validation) return [400, { error: refusalFor(error, schema) }];
  if (error.code?.startsWith('FST_ERR_CTP')) return [error.statusCode, { error: OF_BODIES[error.statusCode] }];
  // Whoever set something hears that it did not work: it would be gone after a restart.
  if (error instanceof NotSaved) {
    log(error.message);
    return [507, { error: 'not saved' }];
  }
  log('request failed:', error.message);
  return [500, { error: 'failed' }];
}
function sayWhatIsWrong(error, { raw, routeOptions }, reply) {
  if (reply.raw.destroyed) return reply.hijack();                  // whoever asked is gone
  // Something large that was refused before anybody read it: nobody waits for the rest.
  if (raw.readableFlowing === null && !raw.complete) reply.header('Connection', 'close');
  const [status, answer] = answerFor(error, routeOptions.schema);
  return reply.code(status).send(answer);
}

/**
 * store, home   storage/store.js, trees/home.js
 * api           the routes of the page's requests, as a plugin of Fastify (api.js)
 * root          the folder of the program: which files of it the page is made of says guard.js
 * Returns the web server. It listens when it is told to.
 */
export function openWebServer({ store, home, api, root }) {
  const app = Fastify({
    bodyLimit: LARGEST,
    requestTimeout: LONGEST_REQUEST_MS,
    exposeHeadRoutes: false,
    rewriteUrl: straightened,
    frameworkErrors: (error, request, reply) => reply.code(400).headers(HEADERS).send({ error: 'address' }),
  });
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

  app.decorateRequest('address', { getter() {
    return this.url.split('?')[0];
  } });
  app.decorateRequest('password', null);                           // that of the page, or nothing
  app.decorateRequest('isEncrypted', false);                       // whether the browser came over https
  takeJson(app);
  app.setErrorHandler(sayWhatIsWrong);

  // ------------------------------------------------------------ who may ask
  app.addHook('onRequest', async (request, reply) => {
    const { raw, address } = request, { settings, trouble } = readSettings();
    for (const [name, value] of Object.entries(HEADERS)) reply.raw.setHeader(name, value);
    if (address === SANDBOX) reply.raw.setHeader('Content-Security-Policy', SANDBOX_POLICY);

    if (isAboutHealth(raw, address)) return reply.code(trouble ? 503 : 200).send({ ok: !trouble });
    need(mayAskMore(raw), 403, 'open the page in Home Assistant');
    if (trouble) return sayDamaged(request, reply, trouble);
    const refused = refusal(raw, request.routeOptions.bodyLimit, settings.names);
    if (refused) throw new Refused(...refused);
    request.password = settings.password;
    request.isEncrypted = isEncrypted(raw, settings.names);
    const isSigningIn = address === '/sign-in' && request.method === 'POST';
    if (isSigningIn || isPublic(address) || isFromHomeAssistant(raw) || isSignedIn(raw, settings.password)) return;
    if (isPage(address)) return signInPage(request, reply);
    throw new Refused(401, 'sign in first');
  });
  /** Nobody knows whether there is a password, so nobody comes in. */
  function sayDamaged(request, reply, trouble) {
    const { address } = request;
    need(!isOfApi(address), 503, trouble);
    // The page that says so has a picture and a style.
    const isPart = isPublic(address) && isPlainPath(address) && /\.(css|svg)$/.test(address);
    return isPart ? sendRaw(request, reply, path.join(root, address)) : damagedPage(request, reply);
  }

  // --------------------------------------------------------------- the files
  /** lib/http.js sends it, for a part of a video has to be sent, too. */
  async function sendRaw(request, reply, file) {
    reply.hijack();
    await sendFile(request.raw, reply.raw, file);
    return reply;
  }
  const notFound = reply => reply.code(404).type('text/plain').send('not found');
  /** A file of the page, a clip of somebody's own show, or a file of an own effect as it was tried. */
  async function sendPart(request, reply) {
    const { address } = request;
    need(!isOfApi(address), 404, 'unknown');
    if (!isPlainPath(address)) return notFound(reply);
    const sendFrom = async (folder, file) => (
      await isNamedSo(folder, file) ? sendRaw(request, reply, path.join(folder, file)) : notFound(reply)
    );
    if (address.startsWith(OWN_CLIPS)) return sendFrom(store.pathOf('clips'), address.slice(OWN_CLIPS.length));
    const [, version, name] = /^\/own-effects\/(\w+)\/([\w-]+\.js)$/.exec(address) ?? [];
    if (!name) {
      if (address === '/' || address === '/index.html') return sendFrom(root, PAGE);
      return isPublic(address) ? sendFrom(root, address) : notFound(reply);
    }
    // As a text and not as a program: the page may only run it in its closed box.
    return home.own.effects.text(version, name) ?? notFound(reply);
  }

  app.register(openSignIn);
  app.register(api, { prefix: API });
  app.get('/*', sendPart);
  app.setNotFoundHandler(async ({ address }) => {
    throw isOfApi(address) ? new Refused(404, 'unknown') : new Refused(405, 'method');
  });
  return app;
}
