/* The connection to Home Assistant, by way of an MQTT broker. It is off until somebody switches it on.
 *
 *   settings.js   which broker
 *   supervisor.js Home Assistant says it itself, if we are an app of it
 *   ../mqtt/      stays connected with it
 *   device.js     a tree as Home Assistant wants it described, so that it appears by itself
 *   state.js      what is on, in its words; now-playing.js: what plays, and who decided that
 *   picture.js    a picture of it
 *   orders.js     what is asked, the same way as from the page
 *   waiting.js    one after the other
 *   names.js      what shows and groups are called there
 *
 * Nobody has to tell this part when something changes. It looks once a second, and at once after a change of the
 * show or the brightness, and says what is another thing than the last time. It never hears its own words, so
 * nothing goes round in circles.
 */
import fs from 'node:fs';
import tls from 'node:tls';
import { find, shows } from '../../player/effects.js';
import { log } from '../../shared/node/log.js';
import { MUSIC_EFFECTS } from '../../effects/music/index.js';
import { Refused, outsideHome } from '../http.js';
import { USUAL_PACE, openClient } from '../mqtt/client.js';
import { NotSaved } from '../store.js';
import { deviceOf } from './device.js';
import { openNames } from './names.js';
import { wordsIn } from './now-playing.js';
import { openOrders } from './orders.js';
import { openPictures } from './picture.js';
import { openBrokerSettings } from './settings.js';
import { stateOf } from './state.js';
import { brokerOfHomeAssistant, isApp, pageInHomeAssistant } from './supervisor.js';
import { GONE, HERE, STARTED, topicsOf } from './topics.js';
import { openWaiting } from './waiting.js';

const LOOK_MS = 1000, SOON_MS = 50;
/** Home Assistant takes a moment to build a device. A state that comes meanwhile would be read with the old names,
 * and be lost. */
const BUILT_MS = 1000;
/** When it starts, many talk at once. A little later is early enough. */
const AFTER_START_MS = 2000;
/** If the owner's broker has a certificate from nobody we know: who vouches for it, as a file in the data folder. */
const OWN_AUTHORITY = 'mqtt-ca.pem';

/**
 * home, store, version   home.js, store.js, and of the program
 * plays                  whether the lights are played from here. If not, another computer does, and tells the broker
 * pace                   see client.js; so tests need not wait
 */
export function openLink({ home, store, version, plays, pace = USUAL_PACE }) {
  let settings = openBrokerSettings(store, { isApp: isApp() });
  let client = null, topics = null;
  let page = null;                       // where ours is in Home Assistant, as soon as it has said it
  let names = null, namesNow = null;     // names.js, and what it made of the shows and groups when we last looked
  const pictures = openPictures({ home, ownClips: store.pathOf('clips') });
  const told = new Map();                // topic -> what the broker keeps there, as far as we said it; of a picture its key
  const builtAt = new Map();             // id of a tree -> when its device is there, in ms
  const watched = new WeakSet();         // the trees that tell us of their changes
  let looking = null, soon = null, again = null;             // timers; `again`: Home Assistant has just started
  let refused = null;                    // the last order that could not be done, for the log

  // ----------------------------------------------------------------- what is said
  /** Said only if it is something else than what is kept there. An empty text takes it away. For a picture `text` is
   * its key, and `bytes()` what is sent. False if it could not be said now; then it is tried again at the next look. */
  function tell(topic, text, bytes = () => text) {
    if (told.get(topic) === text) return true;
    const isSaid = client.publish(topic, bytes(), { retain: true });
    if (isSaid) told.set(topic, text);
    return isSaid;
  }
  /** Everything that can be chosen, and the words for what is on: { shows: [{ id, name }], groups, music, none, words }. */
  function namesOf(all) {
    const { book } = home.own, isOwn = show => !!(show.name || show.titles);
    // Ours keep their names, whatever somebody calls their own, and of those the older ones.
    const made = [...book.profiles(), ...book.recipes(), ...all.filter(show => show.titles)];
    const own = made.map(({ id }) => find(id)).filter(Boolean), none = names.text('entities.no_group');
    return {
      shows: names.ofShows([...all.filter(show => !isOwn(show)), ...own]),
      groups: names.ofGroups(book.groups(), none), none,
      music: names.ofMusic(MUSIC_EFFECTS),
      words: wordsIn(names.text),
    };
  }
  function tellOfTree(tree, effects) {
    const its = topics.ofTree(tree.id), { groups, none, music } = namesNow;
    const device = JSON.stringify(deviceOf({
      topics: its, status: topics.status, version, page, text: names.text,
      name: names.ofTree(home.listed(), tree.id),
      effects, groups: [none, ...groups.map(group => group.name)], music: music.map(effect => effect.name),
    }));
    if (told.get(its.config) !== device) {
      tell(its.config, device);
      told.delete(its.state);
      told.delete(its.picture);
      builtAt.set(tree.id, Date.now() + BUILT_MS);
    }
    if (Date.now() < builtAt.get(tree.id)) return;
    const state = stateOf(tree.state(), namesNow), picture = pictures.of(state);
    tell(its.state, JSON.stringify(state));
    tell(its.picture, picture.key, () => pictures.read(picture));
  }
  /** Takes a tree back: its device disappears from Home Assistant. */
  function takeBack(id) {
    const { config, state, picture } = topics.ofTree(id);
    return [config, state, picture].every(topic => tell(topic, ''));
  }
  function look() {
    if (!client?.state().isConnected) return;
    const all = shows(), mayFlash = home.mayFlash();
    namesNow = namesOf(all);
    const isCalm = ({ id }) => mayFlash || !find(id).flashes;
    const effects = namesNow.shows.filter(isCalm).map(show => show.name);
    const trees = home.trees(), listed = home.listed();
    for (const tree of trees) {
      watch(tree);
      tellOfTree(tree, effects);
    }
    const isListed = id => listed.some(tree => tree.id === id);
    const left = settings.now().told.filter(id => !isListed(id) && !takeBack(id));
    settings.noteTold([...new Set([...left, ...listed.map(tree => tree.id)])]);
  }
  /** Whatever goes wrong here is no reason to disturb the tree. */
  function lookSafely() {
    try {
      look();
    } catch (e) {
      sayRefused(`cannot tell the broker: ${e.message}`);
    }
  }
  function lookSoon() {
    if (!client) return;
    soon ??= setTimeout(() => {
      soon = null;
      lookSafely();
    }, SOON_MS);
  }
  function watch(tree) {
    if (watched.has(tree)) return;
    watched.add(tree);
    tree.onChange(lookSoon);
  }
  /** Somebody new is there, who knows nothing of us. */
  function tellAll() {
    told.clear();
    tell(topics.status, HERE);
    lookSafely();
  }
  /** Once, however often it says that it has started. */
  function tellAllLater() {
    again ??= setTimeout(() => {
      again = null;
      if (client?.state().isConnected) tellAll();
    }, AFTER_START_MS);
  }

  // ---------------------------------------------------------------- what is asked
  const obey = openOrders({ home, names: () => namesNow });
  /** Only once for the same: an automation may ask for something wrong all day. */
  function sayRefused(what) {
    if (what !== refused) log('mqtt:', what);
    refused = what;
  }
  const waiting = openWaiting(doIt);
  function hear({ topic, text, isRetained }) {
    // What the broker has kept was asked some time ago, perhaps last year.
    if (isRetained) return;
    if (topic === STARTED.topic) {
      if (text === STARTED.text) tellAllLater();
      return;
    }
    const { tree: id, what } = topics.orderIn(topic) ?? {};
    if (!home.treeOf(id)) return;
    if (!waiting.add({ id, what, text })) sayRefused('too many orders at once, the oldest are left out');
  }
  async function doIt({ id, what, text }) {
    const tree = home.treeOf(id);
    // Meanwhile it may be gone, or the connection.
    if (!tree || !namesNow) return;
    try {
      await obey(tree, what, text);
    } catch (e) {
      if (e instanceof Refused || e instanceof NotSaved) sayRefused(`tree ${id}, ${what}: ${e.message}`);
      else log('mqtt: that went wrong:', e.stack);
    }
    // Whoever asked gets an answer, also if everything is as it was: then they know that it did not work.
    told.delete(topics.ofTree(id).state);
    lookSoon();
  }

  // --------------------------------------------------------------- the connection
  function authorities() {
    try {
      return [...tls.rootCertificates, fs.readFileSync(store.pathOf(OWN_AUTHORITY), 'utf8')];
    } catch (e) {
      return undefined;                  // there is none: those that Node knows are enough
    }
  }
  function connect() {
    const { automatic, address, port, tls: isEncrypted, name, password, home: id } = settings.now();
    topics = topicsOf(id);
    const to = { address, port, tls: isEncrypted, name, password, authorities: authorities() };
    const about = {
      id: `fairytree${id}`,
      will: { topic: topics.status, text: GONE },
      filters: [...topics.orders, STARTED.topic],
    };
    async function findBroker() {
      page ??= await pageInHomeAssistant();
      return automatic ? brokerOfHomeAssistant() : to;
    }
    client = openClient(findBroker, about, {
      pace, onReady: tellAll, onMessage: hear,
      say: why => log('mqtt:', why === 'connected' ? why : `not connected (${why.replaceAll('_', ' ')})`),
    });
    looking = setInterval(lookSafely, LOOK_MS);
  }
  /** Ends the connection. `forGood`: Home Assistant is to forget the trees; otherwise it only hears that we are gone. */
  async function disconnect({ forGood = false } = {}) {
    if (!client) return;
    const last = client;
    clearInterval(looking);
    clearTimeout(soon);
    clearTimeout(again);
    soon = again = null;
    if (forGood) {
      const left = settings.now().told.filter(id => !takeBack(id));
      tell(topics.status, '');
      settings.noteTold(left);
    } else tell(topics.status, GONE);
    waiting.forget();
    client = null;
    namesNow = null;
    await last.close();
  }
  async function useNames() {
    names = await openNames(settings.now().language);
  }

  /** What the page shows. Never the password: only whether there is one. */
  function forPage() {
    const { on, automatic, address, port, tls: isEncrypted, name, password, language, home: id } = settings.now();
    const { isConnected, why } = client?.state() ?? { isConnected: false, why: null };
    return {
      on, automatic, can_be_automatic: isApp(), address, port, tls: isEncrypted, name, language,
      has_password: !!password, connected: isConnected, why, topics: topicsOf(id).base,
    };
  }
  /** One change after the other, for each may end a connection and begin another. */
  let changing = Promise.resolve();
  async function takeOver(given) {
    const before = settings.now();
    settings.change(given);
    const now = settings.now();
    await useNames();
    const isSame = ['automatic', 'address', 'port', 'tls', 'name', 'password'].every(key => now[key] === before[key]);
    if (client && isSame && now.on && client.state().isConnected) lookSafely();
    else {
      // At another address nobody knows our trees, and at the old one they would stay for ever.
      await disconnect({ forGood: !now.on || now.address !== before.address || now.automatic !== before.automatic });
      if (now.on) connect();
    }
  }

  /** The settings may have another language now, for they were restored from a file. The connection is the same. */
  function readAgain() {
    const { told: known } = settings.now();
    settings.leave();
    settings = openBrokerSettings(store, { isApp: isApp() });
    settings.noteTold(known);            // perhaps that could not be saved until now
    changing = changing.then(useNames).then(lookSoon).catch(e => log('mqtt: the names cannot be read:', e.message));
    return changing;
  }

  return {
    readAgain,
    /** For the page (api.js). */
    requests: {
      'GET mqtt': forPage,
      'POST mqtt': outsideHome(async ({ body }) => {
        if (!plays) throw new Refused(409, 'the lights are not played from here');
        const change = changing.then(() => takeOver(body));
        changing = change.catch(() => {});
        await change;
        return forPage();
      }),
    },
    /** Connects, if it is switched on. */
    async start() {
      if (!plays || !settings.now().on) return;
      try {
        await useNames();
        connect();
      } catch (e) {
        log('mqtt: cannot begin:', e.message);
      }
    },
    async close() {
      await disconnect();
      settings.close();
    },
  };
}
