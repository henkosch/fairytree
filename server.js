#!/usr/bin/env node
/* Serves the page (web/) on the home network, plays the show on the tree, and
 * keeps the settings.
 *
 *   node server.js [--port 8765] [--data FOLDER] [--no-players] [--film] [--log FILE]
 *
 * --port        where the page is (or TREE_PORT)
 * --data        where the settings are kept (or TREE_DATA; otherwise data/ beside this file)
 * --no-players  only serves the page and touches no lights, for working on
 *               effects while another computer runs the tree
 * --film        takes new clips of the built-in effects into web/clips
 * --log         also writes the log into this file
 */
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { keep } from './player/keeper.js';
import { find, flashes, isMeasuring, load, onEdit, setOwn, shows } from './player/effects.js';
import { goFirst } from './player/priority.js';
import { clipsOf, dropClip, saveClip } from './server/clips.js';
import { openFlashing } from './server/flashing.js';
import { HEADERS, SANDBOX, SANDBOX_POLICY, isEncrypted, refusal } from './server/guard.js';
import { failed, send, sendFile, jsonBody } from './server/http.js';
import { isBrightness, openLights } from './server/lights.js';
import { hide, log, logTo, recentLog } from './server/log.js';
import { openOwnEffects } from './server/own-effects.js';
import { layoutFor } from './server/places.js';
import { openProgram } from './server/program.js';
import { endOldPattern, openScan } from './server/scan.js';
import { openSetup } from './server/setup.js';
import { openShow } from './server/show.js';
import { SHORTEST, cookieFor, damagedPage, isSignedIn, setPassword, signIn, signInPage } from './server/sign-in.js';
import { openStore, takeOver } from './server/store.js';
import { asShow, openBook } from './web/app/book.js';
import { same, tidy } from './web/app/settings.js';
import livingRoom from './web/trees/living_room.js';

const { values: options } = parseArgs({ options: {
  port: { type: 'string', default: process.env.TREE_PORT || '8765' }, data: { type: 'string', default: process.env.TREE_DATA }, 'no-players': { type: 'boolean' }, film: { type: 'boolean' }, log: { type: 'string' },
} });
const HERE = import.meta.dirname, WEB = path.join(HERE, 'web'), PLAYERS = !options['no-players'];
const VERSION = JSON.parse(fs.readFileSync(path.join(HERE, 'package.json'), 'utf8')).version;

if (options.log) logTo(path.resolve(options.log));
const store = openStore(path.resolve(options.data || path.join(HERE, 'data')));
// Only into the usual folder: a trial with a folder of its own must not find real lights.
if (!options.data) takeOver(store, HERE);

/** Until lights are set up, a simulated string for each one in the layout. */
const simulated = () => (store.read('layout') || livingRoom).strings.map(s => ({ name: '', driver: 'simulated', leds: s.points.length }));
let configs = store.read('strings'), setUp = configs.length > 0;
if (!setUp) configs = simulated();
const keepPrivate = () => hide(configs.flatMap(c => [c.address, c.id]));
keepPrivate();

/** What the tree and the page are drawn on. Without lights of our own the simulated ones follow the layout. */
const layoutNow = () => (setUp ? layoutFor(store.read('layout'), configs) : store.read('layout'));
let drawnOn = layoutNow();

// Drivers of the owner's own. The players hear of the folder, too (drivers/index.js).
if (!process.env.TREE_DRIVERS && fs.existsSync(store.place('drivers'))) process.env.TREE_DRIVERS = store.place('drivers');

goFirst();
/** Everything here is worked out on the owner's own tree, as far as it can be used. */
const useTree = layout => load(layout).catch(e => { log('this layout cannot be used:', e.message); return load(null); });
await useTree(drawnOn);
const written = openOwnEffects({ store, program: VERSION, layout: layoutNow, changed(id) {
  tellCatalogue();
  // What plays is drawn by the new one from now on, or by something else if it is gone.
  if (show.get().id !== null && !find(show.get().id)) program.another();
  else if (show.playing()?.effect === id) show.renewed();
} });
const own = { profiles: store.read('profiles'), recipes: store.read('recipes') };
let marks = [];                  // ours that flash on this tree only
setOwn({ ...own, effects: written.shows() });
const book = openBook({ groups: store.read('favourites'), ...own }, { find, shows, save(what) {
  if (what === 'groups') return store.write('favourites', book.kept());
  tellCatalogue();
  store.write(what, book[what]());
} });
const tellCatalogue = () => setOwn({ profiles: book.profiles(), recipes: book.recipes(), effects: written.shows(), marks });
const show = openShow(store, find, { codeOf: written.code });
const lights = openLights(store);
/** What somebody wrote never runs in this process, not even to be measured. */
const measured = (id, params, seconds, rest, tuning) => (written.has(id) ? written.measure(id, params, seconds, tuning) : flashes(id, params, seconds, rest));
const flashing = openFlashing({ store, book, flashes: measured, shows, isMeasuring, onMarks(ids) { marks = ids; tellCatalogue(); } });
flashing.useTree(drawnOn);
endOldPattern(store, show, find);
// Before the players start: they begin with what is due now.
const program = openProgram({ store, show, book, lights, find, isMeasuring });

let tree = null;
const state = () => ({
  version: VERSION, set_up: setUp, show: show.get(), shown_s: show.seconds(), brightness: lights.brightness(), flashing: lights.flashing(),
  favourites: book.group().shows, groups: book.groups(), profiles: book.profiles(), recipes: book.recipes(), ...written.state(show.playing()?.effect), marks, ...program.state(), players: PLAYERS, password: !!store.read('settings').password,
  strings: tree ? tree.state() : [], clips: ownClips(),
});

/** After a scan or the setup: the players, our own effects and what is known about flashing go by the new tree. */
function newLayout() {
  const layout = layoutNow();
  if (JSON.stringify(layout) === JSON.stringify(drawnOn)) return;
  drawnOn = layout;
  tree?.setLayout(layout);
  useTree(layout).then(() => { flashing.useTree(layout); written.again(); });
}
/** LEDs on each string: what the lights say, else what the layout has. */
function ledsNow() {
  const placed = (layoutNow() || livingRoom).strings.map(s => s.points.length);
  return tree ? tree.state().map((s, i) => s.leds || placed[i] || 100) : placed;
}
const scan = openScan(store, { show, find, ledsNow, setLayout: newLayout });
const setup = await openSetup({
  strings: () => (setUp ? configs : []), layout: () => store.read('layout'), tree: () => tree,
  async apply(strings, layout) {
    const old = setUp ? configs : [], before = store.read('layout');
    store.write('strings', strings);
    if (layout) store.write('layout', layout);
    // Wound anew by mistake? The scan panel can still go back to what was measured.
    if (layout?.guessed && before && !before.guessed) store.write('layout_before', before);
    scan.reordered(old, strings);
    setUp = strings.length > 0;
    configs = setUp ? strings : simulated();
    keepPrivate();
    newLayout();
    await tree.configure(configs);
  },
});

/** Shows of the owner's own, whose clips stay in the data folder. */
const ownIds = () => [...book.profiles(), ...book.recipes(), ...written.shows()].map(x => x.id);
const isOwn = id => ownIds().includes(id);
/** Which of them have a clip. */
const ownClips = () => { const ids = ownIds(); return ids.length ? clipsOf(ids, store.folder('clips')) : {}; };
/** For the measuring patterns, whose settings have no range: numbers and lists of numbers, nothing deeper. */
const isPlain = params => Object.values(params).every(v => typeof v === 'boolean' || Number.isFinite(v) || (Array.isArray(v) && v.length <= 2000 && v.every(Number.isFinite)));
const isObject = v => !!v && typeof v === 'object' && !Array.isArray(v);
/** Whether a profile is what plays: `playing` is what show.playing() said. */
const isPicture = (id, playing) => { const p = find(id); return p.effect.id === playing.effect && same({ ...p.effect.defaults, ...p.params }, playing.settings); };
const FILE_NAME = /^[\w-]+$/;

/** What somebody chose is counted: measuring a show takes a moment, and what was
 * chosen in the meantime, on whichever phone, must not be undone by it. */
let choices = 0;

const encrypted = req => isEncrypted(req, store.read('settings').names);

/** What the page can ask: path, method, answer. Bodies are small JSON. */
const API = {
  'GET state': (req, res) => send(res, 200, state()),
  'GET layout': (req, res) => send(res, 200, JSON.stringify(layoutNow())),
  'GET log': (req, res) => send(res, 200, `version ${VERSION}, Node ${process.version}, ${os.type()} ${os.release()} ${os.arch()}\n\n${recentLog()}`, 'text/plain; charset=utf-8'),
  'POST show': (req, res) => jsonBody(req, res, async ({ id, params = {} }) => {
    const wanted = id === null ? null : find(id);
    if (id !== null && !wanted) return send(res, 400, { error: 'unknown effect' });
    if (!isObject(params) || (isMeasuring(id) && !isPlain(params))) return send(res, 400, { error: 'params' });
    const mine = ++choices;
    if (wanted && !isMeasuring(id)) {
      params = tidy(params, wanted.effect.defaults, { ...wanted.effect.defaults, ...wanted.params });
      try { if (!lights.flashing() && await flashing.of(wanted, params, { tuning: true })) return send(res, 403, { error: 'flashing' }); }
      catch (e) {
        if (e.replaced) return send(res, 200, state());
        if (e.broken) return send(res, 400, { error: 'broken settings' });
        throw e;
      }
      if (mine !== choices) return send(res, 200, state());
    }
    if (id !== show.get().id) log(id === null ? 'lights off' : 'show ' + id);
    program.pick(id, params);
    send(res, 200, state());
  }),
  'POST lights': (req, res) => jsonBody(req, res, async ({ on, brightness, flashing: allowed }) => {
    if (brightness !== undefined && !isBrightness(brightness)) return send(res, 400, { error: 'brightness is 5 to 100' });
    if (brightness !== undefined) program.setBrightness(brightness);
    if (allowed !== undefined) {
      lights.setFlashing(!!allowed);
      log('flashing', allowed ? 'allowed' : 'never');
      const { id, params } = show.get(), now = !allowed && id !== null && !isMeasuring(id) && find(id);
      // By what plays then, not by what was chosen: a choice that was refused meanwhile leaves this one on.
      if (now && await flashing.of(now, params).catch(() => true) && show.get().id === id && same(show.get().params, params)) program.replace();
    }
    if (on !== undefined) { choices++; log(on ? 'lights on' : 'lights off'); if (on) program.switchOn(); else program.switchOff(); }
    send(res, 200, state());
  }),
  'POST favourite': (req, res) => jsonBody(req, res, ({ id, on, group }) => {
    if (!book.star(id, !!on, group)) return send(res, 400, { error: 'unknown effect or group' });
    log(on ? 'favourite' : 'not favourite', id);
    send(res, 200, state());
  }),
  'POST rotate': (req, res) => jsonBody(req, res, ({ on, group }) => {
    if (!book.group(group)) return send(res, 400, { error: 'unknown group' });
    choices++;
    program.setRotation(!!on, group);
    log('rotation', on ? 'on' : 'off');
    send(res, 200, state());
  }),
  'POST group': (req, res) => jsonBody(req, res, group => {
    const id = book.saveGroup(group);
    send(res, id ? 200 : 400, id ? { ...state(), saved: id } : { error: 'a group needs a name and known shows' });
  }),
  'POST profile': (req, res) => jsonBody(req, res, profile => {
    const before = show.playing(), { id: on, params: tuned } = show.get(), old = book.profiles().find(p => p.id === profile.id);
    const id = book.saveProfile(profile);
    if (!id) return send(res, 400, { error: 'a profile needs a name and a known effect' });
    log('profile', id, 'saved');
    // With other settings its film is not true any more.
    if (old && !same(old.params, book.profiles().find(p => p.id === id).params)) dropClip(id, store.folder('clips'));
    // The tree shows just this already: it goes on under the new name.
    if (id !== on && before && find(on).effect.id === before.effect && isPicture(id, before)) show.rename(id);
    // The profile that plays was changed. What was tuned on top of it since then stays.
    else if (id === on) show.rename(id, Object.keys(tuned).length ? asShow(before.settings, find(id)) : {});
    flashing.measure();
    send(res, 200, { ...state(), saved: id });
  }),
  'POST recipe': (req, res) => jsonBody(req, res, recipe => {
    const before = show.playing()?.settings.recipe, id = book.saveRecipe(recipe);
    if (!id) return send(res, 400, { error: 'not a good recipe' });
    log('recipe', id, 'saved');
    // The tree shows just this already: it goes on under its own id.
    if (before && same(before.layers, find(id).params.recipe.layers)) show.rename(id);
    flashing.measure();
    send(res, 200, { ...state(), saved: id });
  }),
  'POST remove': (req, res) => jsonBody(req, res, ({ id }) => {
    const before = show.playing(), plays = show.get().id === id;
    if (!book.remove(id)) return send(res, 400, { error: 'nothing to remove' });
    log('removed', id);
    dropClip(id, store.folder('clips'));
    // The picture stays: from now on it is the effect with these settings.
    if (plays) show.rename(before.effect, asShow(before.settings, find(before.effect)));
    send(res, 200, state());
  }),
  'POST timetable': (req, res) => jsonBody(req, res, ({ on, slots, slot, remove, follow }) => {
    choices++;
    if ([on, slots, slot, remove].some(x => x !== undefined) && !program.setTimetable({ on, slots, slot, remove })) return send(res, 400, { error: 'these times make no sense' });
    if (follow) program.follow();
    send(res, 200, state());
  }),
  'POST password': (req, res) => jsonBody(req, res, async ({ password }) => {
    if (password !== null && !(typeof password === 'string' && password.length >= SHORTEST)) return send(res, 400, { error: `at least ${SHORTEST} characters, or null for none` });
    await setPassword(store, password);
    log(password === null ? 'password removed' : 'password set');
    // Whoever set it stays signed in; everybody else has to sign in again.
    res.setHeader('Set-Cookie', cookieFor(store.read('settings').password, encrypted(req)));
    send(res, 200, state());
  }),
  'POST sign-out': (req, res) => { res.setHeader('Set-Cookie', cookieFor(null, encrypted(req))); send(res, 200, { ok: true }); },
  'POST clip': (req, res, url) => {
    const id = url.searchParams.get('id') || '';
    if (isOwn(id) && FILE_NAME.test(id)) return saveClip(req, res, id, store.folder('clips'));
    if (!find(id)) return send(res, 400, { error: 'unknown effect' });
    // The clips that come with the program are filmed by its developers (tools/record-clips.js).
    if (!options.film) return send(res, 403, { error: 'start the server with --film for that' });
    return saveClip(req, res, id, path.join(WEB, 'clips'));
  },
};

// Our files have plain names only: nothing here leads out of the folder.
const FILE = /^(\/[\w-][\w.-]*)*\/?$/;
let broken = false;                // the settings, when they were last read

async function answer(req, res) {
  for (const [name, value] of Object.entries(HEADERS)) res.setHeader(name, value);
  let url;
  try { url = new URL(req.url, 'http://local'); } catch (e) { return send(res, 400, { error: 'address' }); }
  const file = url.pathname;
  if (file === SANDBOX) res.setHeader('Content-Security-Policy', SANDBOX_POLICY);
  let settings;
  try { settings = store.read('settings'); broken = false; } catch (e) {
    if (!broken) log(e.message);
    broken = true;
    if (/\.(css|svg)$/.test(file) && FILE.test(file)) return sendFile(req, res, path.join(WEB, file));
    return file.startsWith('/api/') ? send(res, 503, { error: e.message }) : damagedPage(req, res);
  }
  const refused = refusal(req, file, settings.names);
  if (refused) {
    res.setHeader('Connection', 'close');            // whatever else it wanted to send
    return send(res, refused[0], { error: refused[1] });
  }
  if (file === '/sign-in' && req.method === 'POST') return signIn(req, res, settings.password, encrypted(req));
  if (!isSignedIn(req, settings.password)) {
    // The files that come with the program are no secret; everything else is.
    const shipped = (/\.(js|css|svg|png|jpg|mp4|woff2)$/.test(file) || file === SANDBOX) && !/^\/own-(clips|effects)\//.test(file);
    if (!shipped) return /^\/[^/]*$/.test(file) ? signInPage(req, res) : send(res, 401, { error: 'sign in first' });
  }
  if (file === '/sign-in') { res.writeHead(303, { Location: './' }); return res.end(); }

  if (file.startsWith('/api/scan/')) return scan.answer(req, res, file.slice(10), url);
  if (/^\/api\/setup(\/|$)/.test(file)) return setup(req, res, file.slice(11));
  if (file.startsWith('/api/')) {
    const request = API[`${req.method} ${file.slice(5)}`];
    return request ? request(req, res, url) : send(res, 404, { error: 'unknown' });
  }
  if (req.method !== 'GET') return send(res, 405, { error: 'method' });
  if (!FILE.test(file)) return send(res, 404, 'not found', 'text/plain');
  if (file.startsWith('/own-clips/')) return sendFile(req, res, path.join(store.folder('clips'), file.slice(11)));
  const [, version, name] = /^\/own-effects\/(\w+)\/([\w-]+\.js)$/.exec(file) || [];
  if (name) { const text = written.text(version, name); return text === undefined ? send(res, 404, 'not found', 'text/plain') : send(res, 200, text, 'text/javascript; charset=utf-8'); }
  return sendFile(req, res, path.join(WEB, file === '/' ? 'index.html' : file));
}

const server = http.createServer((req, res) => {
  res.on('error', () => {});
  answer(req, res).catch(e => failed(res, e));
});
// A long video over a weak Wi-Fi takes its time.
server.requestTimeout = 3600e3;

onEdit(() => log('effects reloaded'), log);

server.on('error', e => {
  log(e.code === 'EADDRINUSE' ? `port ${options.port} is taken: is another server running?` : e.message);
  process.exit(1);
});
// The page first: if its port is taken, another server already runs the tree.
server.listen(Number(options.port), '0.0.0.0', async () => {
  const ips = Object.values(os.networkInterfaces()).flat().filter(a => a && a.family === 'IPv4' && !a.internal).map(a => a.address);
  log('open', ['localhost', ...ips].map(ip => `http://${ip}:${server.address().port}`).join('  '));
  if (!PLAYERS) return log('pages only, the tree is not played from here');
  tree = await keep(configs, {
    layout: layoutNow(), show: show.forPlayers(), light: lights.forPlayers(),
    save: changed => { configs = changed; keepPrivate(); store.write('strings', changed); },
    mistake: ({ id, version, problem }) => written.failed(id, version, problem), stuck: ({ id, version }) => written.ban(id, version),
  });
  show.onChange(() => tree.setShow(show.forPlayers()));
  lights.onChange(() => tree.setLight(lights.forPlayers()));
});

// Everything above answers for its own mistakes. If one slips through all the
// same, a dark tree would be worse than a request that went wrong.
for (const event of ['uncaughtException', 'unhandledRejection']) process.on(event, e => log('error:', e?.stack || e));

let ending = false;
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, async () => {
  if (ending) return;
  ending = true;
  written.close(); scan.close(); program.close(); show.close(); lights.close();
  await tree?.close();
  process.exit(0);
});
