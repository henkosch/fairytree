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
import { now } from './common/clock.js';
import { find, isMeasuring, onEdit, setOwn, shows } from './player/effects.js';
import { goFirst } from './common/priority.js';
import { clipsOf, dropClip, saveClip } from './server/clips.js';
import { HEADERS, SANDBOX, SANDBOX_POLICY, isEncrypted, refusal } from './server/guard.js';
import { failed, send, sendFile, jsonBody, wholeBody } from './server/http.js';
import { isBrightness } from './server/lights.js';
import { hide, log, logTo, recentLog } from './common/log.js';
import { openLine } from './server/line.js';
import { openOwnEffects } from './server/own-effects.js';
import { sameLights } from './server/places.js';
import { SHORTEST, cookieFor, damagedPage, isSignedIn, setPassword, signIn, signInPage } from './server/sign-in.js';
import { openStore, takeOver } from './server/store.js';
import { loadFirst, openStrings, openTree } from './server/tree.js';
import { asShow, cleanName, openBook } from './web/shared/book.js';
import { copyOf, tidyScreen } from './web/shared/screen.js';
import { same, tidy } from './web/shared/settings.js';

const { values: options } = parseArgs({ options: {
  port: { type: 'string', default: process.env.TREE_PORT || '8765' }, data: { type: 'string', default: process.env.TREE_DATA }, 'no-players': { type: 'boolean' }, film: { type: 'boolean' }, log: { type: 'string' },
} });
const HERE = import.meta.dirname, WEB = path.join(HERE, 'web'), PLAYERS = !options['no-players'];
const VERSION = JSON.parse(fs.readFileSync(path.join(HERE, 'package.json'), 'utf8')).version;

if (options.log) logTo(path.resolve(options.log));
const store = openStore(path.resolve(options.data || path.join(HERE, 'data')));
// Only into the usual folder: a trial with a folder of its own must not find real lights.
if (!options.data) takeOver(store, HERE);

// Drivers of the owner's own. The players hear of the folder, too (drivers/index.js).
if (!process.env.TREE_DRIVERS && fs.existsSync(store.place('drivers'))) process.env.TREE_DRIVERS = store.place('drivers');

goFirst();
// ------------------------------------------------------------ the trees
/* A home with one tree has all its files in the data folder, and no trees.json.
 * Further trees have a folder each, trees/2, trees/3 ..., with the files that
 * are about one tree. The shared ones stay where they are.
 */
const FIRST_TREE = '1', MOST_TREES = 10;
const folderOf = id => (id === FIRST_TREE ? store : openStore(store.place('trees/' + id)));
/** What trees.json says: { id, name }, the first tree at the top. */
let listed = store.read('trees').map(t => ({ ...t, id: String(t.id) })).filter(({ id }, i, all) => /^[1-9]\d{0,3}$/.test(id) && all.findIndex(t => t.id === id) === i);
if (!listed.some(t => t.id === FIRST_TREE)) listed.unshift({ id: FIRST_TREE });
listed.sort((a, b) => a.id - b.id);
const trees = [];                // those in use, in the same order
const firstStrings = openStrings(store);
const stringsOf = new Map([[FIRST_TREE, firstStrings]]);

/** Everything here is worked out on the owner's own tree, as far as it can be used. */
await loadFirst(firstStrings.layout());
const written = openOwnEffects({
  store, program: VERSION,
  // Each layout once: two trees that are not set up yet are the same.
  layouts: () => [...new Map([...stringsOf.values()].map(s => s.layout()).map(layout => [JSON.stringify(layout), layout])).values()],
  changed(id) { tellCatalogue(); for (const tree of trees) tree.effectChanged(id); },
});
const own = { profiles: store.read('profiles'), recipes: store.read('recipes') };
const marks = new Map(listed.slice(1).map(({ id }) => [id, folderOf(id).read('flashing').flashing || []]));       // tree -> ours that flash on it
const allMarks = () => [...new Set([...marks.values()].flat())];
setOwn({ ...own, effects: written.shows(), marks: allMarks() });
const book = openBook({ groups: store.read('favourites'), ...own }, { find, shows, save(what) {
  if (what === 'groups') return store.write('favourites', book.kept());
  tellCatalogue();
  store.write(what, book[what]());
} });
const tellCatalogue = () => setOwn({ profiles: book.profiles(), recipes: book.recipes(), effects: written.shows(), marks: allMarks() });

async function flashesAnywhere(id, params, seconds, rest) {
  await null;                    // while the trees are being opened: until all are there
  for (const tree of [...trees]) if (await tree.flashes(id, params, seconds, rest)) return true;
  return false;
}
const measureInTurn = openLine();
/** Resolves to whether something flashes on any of the trees. */
const flashes = (id, params, seconds, rest, tuning) => measureInTurn(id, () => flashesAnywhere(id, params, seconds, rest), { tuning });
/** The other tree that has these lights: { id, blink() }, or nothing. Simulated ones are nobody's. */
function whoHas(mine, string) {
  if (!string.address && !string.id) return undefined;
  for (const tree of trees) {
    const i = tree.id === mine ? -1 : tree.strings().findIndex(s => sameLights(s, string));
    if (i >= 0) return { id: tree.id, blink: () => tree.blink(i) };
  }
}
const keepPrivate = () => hide([...stringsOf.values()].flatMap(s => s.all()).flatMap(c => [c.address, c.id]));
keepPrivate();

/** Opens a tree, all in one go. One that fails is left out, and the others never notice. */
function open(id) {
  const store = folderOf(id);
  try {
    const strings = id === FIRST_TREE ? firstStrings : openStrings(store);
    stringsOf.set(id, strings);
    const tree = openTree(id, { store, strings, home: {
      first: trees[0], find, shows, isMeasuring, book, written, flashes, strings: keepPrivate,
      marks(ids) { if (stringsOf.has(id)) { marks.set(id, ids); tellCatalogue(); } },
      elsewhere: string => whoHas(id, string),
      take: strings => Promise.all(trees.filter(t => t.id !== id).map(t => t.release(strings.filter(s => s.address || s.id)))),
    } });
    // The files may have been changed by hand: two players on one string would only fight over it.
    const doubles = strings.own().filter(s => whoHas(id, s));
    if (doubles.length) {
      log(`tree ${id}: ${doubles.length === 1 ? 'one of its strings is' : doubles.length + ' of its strings are'} on another tree too, and taken off this one`);
      tree.release(doubles);
    }
    trees.push(tree);
    return tree;
  } catch (e) {
    if (id === FIRST_TREE) throw e;
    log(`tree ${id} cannot be used:`, e.stack);
    stringsOf.delete(id); marks.delete(id);
    return null;
  }
}
for (const { id } of listed) open(id);
const treeOf = id => trees.find(t => t.id === id);
const play = tree => tree.play().catch(e => log(`tree ${tree.id} is not played:`, e.stack));

/** `sample`: what it is made of (copyOf in web/shared/screen.js). It gets a copy: its look, and the
 * places of the sample's LEDs until it has lights of its own. */
function addTree(name, sample) {
  // The folder of one that was removed is kept, so its number is not used again.
  let id = 2;
  while (listed.some(t => t.id === String(id)) || fs.existsSync(store.place('trees/' + id))) id++;
  store.folder('trees/' + id);
  id = String(id);
  if (sample) for (const what of ['look', 'layout']) folderOf(id).write(what, sample[what]);
  const next = [...listed, { id, name }];
  store.write('trees', next);
  listed = next;
  const tree = open(id);
  if (tree && PLAYERS) play(tree);
  written.again();
  return tree;
}
/** Its lights get their own mode back. Its folder stays. */
async function removeTree(tree) {
  const next = listed.filter(t => t.id !== tree.id);
  store.write('trees', next);
  listed = next;
  trees.splice(trees.indexOf(tree), 1); stringsOf.delete(tree.id); marks.delete(tree.id);
  tellCatalogue();
  await tree.close();
  // What flashed on that one only does not flash any more.
  book.forgetMeasured(); trees[0].flashing.forget(); trees[0].flashing.measure(); written.again();
}

/** For the page: all trees, also those that could not be opened. */
const about = ({ id, name = '' }) => {
  const tree = treeOf(id);
  const strings = tree?.strings() ?? [];
  return tree ? { id, name, strings: strings.length, leds: strings.reduce((n, s) => n + (s.leds || 0), 0), real: strings.some(s => s.driver !== 'simulated'), timetable: tree.program.hasTimetable() } : { id, name, real: false, timetable: false, failed: true };
};
/** What the page is told about a tree. With one tree there is no word about others. */
const state = tree => ({
  version: VERSION, ...tree.state(), flashing: tree.lights.flashing(),
  favourites: book.group().shows, groups: book.groups(), profiles: book.profiles(), recipes: book.recipes(), ...written.state(tree.show.playing()?.effect), marks: allMarks(),
  players: PLAYERS, password: !!store.read('settings').password, clips: ownClips(),
  ...(listed.length > 1 && { tree: tree.id, trees: listed.map(about) }),
});

/** Shows of the owner's own, whose clips stay in the data folder. */
const ownIds = () => [...book.profiles(), ...book.recipes(), ...written.shows()].map(x => x.id);
const isOwn = id => ownIds().includes(id);
/** Which of them have a clip. */
const ownClips = () => { const ids = ownIds(); return ids.length ? clipsOf(ids, store.folder('clips')) : {}; };
/** What each tree plays just now, before something about own shows changes. */
const playing = () => trees.map(({ show }) => ({ show, was: show.playing(), ...show.get() }));
const { flashing } = trees[0];     // the own shows are measured by the first tree, for all of them
/** For the measuring patterns, whose settings have no range: numbers and lists of numbers, nothing deeper. */
const isPlain = params => Object.values(params).every(v => typeof v === 'boolean' || Number.isFinite(v) || (Array.isArray(v) && v.length <= 2000 && v.every(Number.isFinite)));
const isObject = v => !!v && typeof v === 'object' && !Array.isArray(v);
/** Whether a profile is what plays: `playing` is what show.playing() said. */
const isPicture = (id, playing) => { const p = find(id); return p.effect.id === playing.effect && same({ ...p.effect.defaults, ...p.params }, playing.settings); };
const FILE_NAME = /^[\w-]+$/;

/** Several trees that play the same are in step: from when the first of them
 * began with it, or from now on. For one tree there is nothing to be said. */
function together(targets, id) {
  if (targets.length < 2) return undefined;
  return (id !== undefined && targets.find(t => t.show.get().id === id) || null)?.show.start() ?? now();
}

const encrypted = req => isEncrypted(req, store.read('settings').names);

/** What the page can ask: path, method, answer. Bodies are small JSON. `tree` is
 * the one the request is about, and `targets` that one, or all of them. */
const API = {
  'GET state': (req, res, { tree }) => send(res, 200, state(tree)),
  'GET layout': (req, res, { tree }) => send(res, 200, JSON.stringify(tree.layout())),
  'GET log': (req, res) => send(res, 200, `version ${VERSION}, Node ${process.version}, ${os.type()} ${os.release()} ${os.arch()}\n\n${recentLog()}`, 'text/plain; charset=utf-8'),
  'POST show': (req, res, { tree, targets }) => jsonBody(req, res, async ({ id, params = {}, go_on: goOn }) => {
    const wanted = id === null ? null : find(id);
    if (id !== null && !wanted) return send(res, 400, { error: 'unknown effect' });
    if (!isObject(params) || (isMeasuring(id) && !isPlain(params))) return send(res, 400, { error: 'params' });
    const mine = targets.map(t => ++t.choices);
    if (wanted && !isMeasuring(id)) {
      params = tidy(params, wanted.effect.defaults, { ...wanted.effect.defaults, ...wanted.params });
      try { if (!tree.lights.flashing() && await flashing.of(wanted, params, { tuning: true })) return send(res, 403, { error: 'flashing' }); }
      catch (e) {
        if (e.replaced) return send(res, 200, state(tree));
        if (e.problem) return send(res, 400, { error: 'broken settings' });
        throw e;
      }
      targets = targets.filter((t, i) => t.choices === mine[i]);
    }
    if (targets.some(t => t.show.get().id !== id)) log(id === null ? 'lights off' : 'show ' + id);
    const from = together(targets, id);
    for (const t of targets) { t.live.end('chosen'); t.program.pick(id, params, { from, goOn: goOn === true }); }
    send(res, 200, state(tree));
  }),
  'POST lights': (req, res, { tree, targets }) => jsonBody(req, res, async ({ on, brightness, flashing: allowed }) => {
    if (brightness !== undefined && !isBrightness(brightness)) return send(res, 400, { error: 'brightness is 5 to 100' });
    if (brightness !== undefined) for (const t of targets) t.program.setBrightness(brightness);
    if (allowed !== undefined) {
      // One answer for the whole home.
      trees[0].lights.setFlashing(!!allowed);
      log('flashing', allowed ? 'allowed' : 'never');
      if (!allowed) for (const t of trees) t.live.calm();
      if (!allowed) for (const t of [...trees]) {
        const { id, params } = t.show.get(), plays = id !== null && !isMeasuring(id) && find(id);
        // By what plays then, not by what was chosen: a choice that was refused meanwhile leaves this one on.
        if (plays && await flashing.of(plays, params).catch(() => true) && t.show.get().id === id && same(t.show.get().params, params)) t.program.replace();
      }
    }
    if (on !== undefined) {
      log(on ? 'lights on' : 'lights off');
      const from = together(targets);
      for (const t of targets) {
        t.choices++;
        t.live.end(on ? 'chosen' : 'lights');
        // In step with one that shows the same already.
        if (on) t.program.switchOn({ from: from && (targets.find(o => o.show.get().id === t.show.last().id)?.show.start() ?? from) }); else t.program.switchOff();
      }
    }
    send(res, 200, state(tree));
  }),
  'POST favourite': (req, res, { tree }) => jsonBody(req, res, ({ id, on, group }) => {
    if (!book.star(id, !!on, group)) return send(res, 400, { error: 'unknown effect or group' });
    log(on ? 'favourite' : 'not favourite', id);
    send(res, 200, state(tree));
  }),
  'POST rotate': (req, res, { tree }) => jsonBody(req, res, ({ on, group }) => {
    if (!book.group(group)) return send(res, 400, { error: 'unknown group' });
    tree.choices++;
    if (on) tree.live.end('chosen');
    tree.program.setRotation(!!on, group);
    log('rotation', on ? 'on' : 'off');
    send(res, 200, state(tree));
  }),
  'POST next': (req, res, { tree }) => jsonBody(req, res, () => {
    tree.choices++;
    tree.live.end('chosen');
    tree.program.next();
    send(res, 200, state(tree));
  }),
  'POST group': (req, res, { tree }) => jsonBody(req, res, group => {
    const id = book.saveGroup(group);
    send(res, id ? 200 : 400, id ? { ...state(tree), saved: id } : { error: 'a group needs a name and known shows' });
  }),
  'POST profile': (req, res, { tree }) => jsonBody(req, res, profile => {
    const before = playing(), old = book.profiles().find(p => p.id === profile.id);
    const id = book.saveProfile(profile);
    if (!id) return send(res, 400, { error: 'a profile needs a name and a known effect' });
    log('profile', id, 'saved');
    // With other settings its film is not true any more.
    if (old && !same(old.params, book.profiles().find(p => p.id === id).params)) dropClip(id, store.folder('clips'));
    for (const { show, was, id: on, params: tuned } of before) {
      // The tree shows just this already: it goes on under the new name.
      if (id !== on && was && find(on).effect.id === was.effect && isPicture(id, was)) show.rename(id);
      // The profile that plays was changed. What was tuned on top of it since then stays.
      else if (id === on) show.rename(id, Object.keys(tuned).length ? asShow(was.settings, find(id)) : {});
    }
    flashing.measure();
    send(res, 200, { ...state(tree), saved: id });
  }),
  'POST recipe': (req, res, { tree }) => jsonBody(req, res, recipe => {
    const before = playing(), id = book.saveRecipe(recipe);
    if (!id) return send(res, 400, { error: 'not a good recipe' });
    log('recipe', id, 'saved');
    // The tree shows just this already: it goes on under its own id.
    for (const { show, was } of before) if (was?.settings.recipe && same(was.settings.recipe.layers, find(id).params.recipe.layers)) show.rename(id);
    flashing.measure();
    send(res, 200, { ...state(tree), saved: id });
  }),
  'POST remove': (req, res, { tree }) => jsonBody(req, res, ({ id }) => {
    const before = playing().filter(p => p.id === id);
    if (!book.remove(id)) return send(res, 400, { error: 'nothing to remove' });
    log('removed', id);
    dropClip(id, store.folder('clips'));
    // The picture stays: from now on it is the effect with these settings.
    for (const { show, was } of before) show.rename(was.effect, asShow(was.settings, find(was.effect)));
    send(res, 200, state(tree));
  }),
  'POST timetable': (req, res, { tree }) => jsonBody(req, res, ({ on, slots, slot, remove, follow, copy }) => {
    const { program } = tree;
    tree.choices++;
    if (copy !== undefined) slots = treeOf(copy)?.program.state().timetable.slots ?? null;
    if ([on, slots, slot, remove].some(x => x !== undefined) && !program.setTimetable({ on, slots, slot, remove })) return send(res, 400, { error: 'these times make no sense' });
    if (follow) { tree.live.end('chosen'); program.follow(); }
    send(res, 200, state(tree));
  }),
  'POST look': (req, res, { tree }) => jsonBody(req, res, look => (tree.setLook(look) ? send(res, 200, state(tree)) : send(res, 400, { error: 'look' }))),
  'POST tree': (req, res, { tree }) => jsonBody(req, res, async ({ id, name, sample }) => {
    if (id === undefined) {
      if (listed.length >= MOST_TREES) return send(res, 409, { error: 'too many trees' });
      const added = addTree(cleanName(name ?? ''), sample === undefined ? null : copyOf(tidyScreen(sample)));
      if (!added) return send(res, 500, { error: 'failed' });
      log('a tree more:', added.id);
      return send(res, 200, { ...state(tree), saved: added.id });
    }
    if (!listed.some(t => t.id === id)) return send(res, 400, { error: 'unknown tree' });
    if (name !== undefined) {
      const next = listed.map(t => (t.id === id ? { ...t, name: cleanName(name) } : t));
      store.write('trees', next);
      listed = next;
    }
    if (sample !== undefined) {
      const empty = treeOf(id);
      if (!empty || empty.strings().length || empty.measured()) return send(res, 409, { error: 'it has strings, or was measured' });
      await empty.become(copyOf(tidyScreen(sample)));
    }
    send(res, 200, { ...state(tree), saved: id });
  }),
  'POST tree/remove': (req, res) => jsonBody(req, res, async ({ id }) => {
    // The first one's files are the home's.
    const tree = id !== FIRST_TREE && treeOf(id);
    if (!tree) return send(res, 400, { error: 'unknown tree' });
    await removeTree(tree);
    log(`tree ${id} removed, its files stay in`, store.place('trees/' + id));
    send(res, 200, state(trees[0]));
  }),
  'POST password': (req, res, { tree }) => jsonBody(req, res, async ({ password }) => {
    if (password !== null && !(typeof password === 'string' && password.length >= SHORTEST)) return send(res, 400, { error: `at least ${SHORTEST} characters, or null for none` });
    await setPassword(store, password);
    log(password === null ? 'password removed' : 'password set');
    // Whoever set it stays signed in; everybody else has to sign in again.
    res.setHeader('Set-Cookie', cookieFor(store.read('settings').password, encrypted(req)));
    send(res, 200, state(tree));
  }),
  'POST sign-out': (req, res) => { res.setHeader('Set-Cookie', cookieFor(null, encrypted(req))); send(res, 200, { ok: true }); },
  // Pictures of what somebody is writing, never the code (server/live.js).
  'POST live/begin': (req, res, { tree }) => jsonBody(req, res, async () => { const { status, body } = await tree.live.begin(); send(res, status, body); }),
  'POST live/pictures': async (req, res, { tree, url }) => {
    // No website can send this kind without asking first, and it would be refused.
    if (req.headers['content-type'] !== 'application/octet-stream') { req.resume(); return send(res, 415, { error: 'send the bytes of the pictures' }); }
    const { status, body } = tree.live.pictures(req.headers['live-token'], Number(url.searchParams.get('from') ?? NaN), await wholeBody(req));
    send(res, status, body);
  },
  'POST live/stop': (req, res, { tree }) => jsonBody(req, res, ({ token }) => { const { status, body } = tree.live.stop(token); send(res, status, body); }),
  'POST clip': (req, res, { url }) => {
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

  if (file.startsWith('/api/')) {
    // Without a word about it the first tree is meant; with `all`, the others too.
    const tree = treeOf(url.searchParams.get('tree') ?? FIRST_TREE);
    if (!tree) { req.resume(); return send(res, 404, { error: 'unknown tree' }); }
    if (file.startsWith('/api/scan/')) return tree.scan(req, res, file.slice(10), url);
    if (/^\/api\/setup(\/|$)/.test(file)) return tree.setup(req, res, file.slice(11));
    const request = API[`${req.method} ${file.slice(5)}`];
    return request ? request(req, res, { url, tree, targets: url.searchParams.has('all') ? [...trees] : [tree] }) : send(res, 404, { error: 'unknown' });
  }
  if (req.method !== 'GET') return send(res, 405, { error: 'method' });
  if (!FILE.test(file)) return send(res, 404, 'not found', 'text/plain');
  if (file.startsWith('/own-clips/')) return sendFile(req, res, path.join(store.folder('clips'), file.slice(11)));
  // As a text and not as a program: the page may only run it in its closed box.
  const [, version, name] = /^\/own-effects\/(\w+)\/([\w-]+\.js)$/.exec(file) || [];
  if (name) { const text = written.text(version, name); return text === undefined ? send(res, 404, 'not found', 'text/plain') : send(res, 200, text, 'text/plain; charset=utf-8'); }
  return sendFile(req, res, path.join(WEB, file === '/' ? 'index.html' : file));
}

const server = http.createServer((req, res) => {
  res.on('error', () => {});
  answer(req, res).catch(e => failed(res, e));
});
// A long video over a weak Wi-Fi takes its time.
server.requestTimeout = 3600e3;

onEdit(() => { for (const tree of trees) tree.renew(); log('effects reloaded'); }, log);

server.on('error', e => {
  log(e.code === 'EADDRINUSE' ? `port ${options.port} is taken: is another server running?` : e.message);
  process.exit(1);
});
// The page first: if its port is taken, another server already runs the tree.
server.listen(Number(options.port), '0.0.0.0', async () => {
  const ips = Object.values(os.networkInterfaces()).flat().filter(a => a && a.family === 'IPv4' && !a.internal).map(a => a.address);
  log('open', ['localhost', ...ips].map(ip => `http://${ip}:${server.address().port}`).join('  '));
  if (!PLAYERS) return log('pages only, the tree is not played from here');
  await Promise.all(trees.map(play));
});

// Everything above answers for its own mistakes. If one slips through all the
// same, a dark tree would be worse than a request that went wrong.
for (const event of ['uncaughtException', 'unhandledRejection']) process.on(event, e => log('error:', e?.stack || e));

let ending = false;
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(signal, async () => {
  if (ending) return;
  ending = true;
  written.close();
  await Promise.all(trees.map(t => t.close()));
  process.exit(0);
});
