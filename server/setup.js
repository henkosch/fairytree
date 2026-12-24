/* Setting up the lights of one tree from the page: which strings hang on it, in
 * which order, and how they are wound.
 */
import { createHash } from 'node:crypto';
import dns from 'node:dns/promises';
import naturalTree from '../shared/trees/natural.js';
import { log } from '../shared/node/log.js';
import { sameLights } from '../shared/same-lights.js';
import { areTooMany, driversForPage, openEntryCheck } from './entries.js';
import { isHomeAddress } from './home-addresses.js';
import { Refused } from './http.js';
import { fitted, isFlat, isMapFor } from './lights-map.js';
import { carryOver, ledsOf } from './points.js';

const MOST_TURNS = 60, MOST_SEEDS = 9999;

/** Whether lights can be at this address, or at that of the computer with this name. */
const isAtHome = async name => isHomeAddress(name) && dns.lookup(name).then(
  ({ address }) => isHomeAddress(address),
  () => false,
);

/** What a person can say about how the strings are wound: the settings of
 * naturalTree, and those of the sample a tree was made from. What they did not
 * say about the direction the scan asks later. */
function tidyWound({ turns, from, clockwise, stacked, regular, seed }) {
  const isSeed = Number.isInteger(seed) && seed >= 1 && seed <= MOST_SEEDS;
  return {
    ...(Number.isFinite(turns) && turns >= 1 && turns <= MOST_TURNS && { turns }),
    from: from === 'top' ? 'top' : 'bottom',
    stacked: stacked === true,
    ...(typeof clockwise === 'boolean' && { clockwise }),
    ...(regular === true && { regular }),
    ...(isSeed && { seed }),
  };
}
/** A layout for strings that are wound like this. */
function layoutWound(wound, leds) {
  return { ...naturalTree({ leds, ...wound, smooth: wound.regular }), wound, guessed: true };
}
const hashOf = value => createHash('sha256').update(JSON.stringify(value)).digest('hex').slice(0, 12);

/** What the page can ask for the setup: request -> handler (http.js).
 *
 * id                     of the tree
 * strings()              the strings set up so far, as in strings.json
 * layout()               the stored layout, or null
 * places()               where the LEDs are on it, as it is played: never null
 * place(layout)          has them somewhere else from now on; the layout before can be gone back to
 * player                 knows the kinds of lights, and finds them (docs/architecture/player-api.md)
 * isPlayed()             whether this tree is played from here
 * elsewhere(string)      the id of the other tree of this home that has it, or nothing
 * onOtherTrees()         what hangs on the others: [{ id, strings }]
 * hang(strings, layout)  puts them on this tree and takes them off the others: all of it, or an error and nothing
 *                        has changed. Resolves when they play here
 */
export function openSetup({ id, strings, layout, places, place, player, isPlayed, elsewhere, onOtherTrees, hang }) {
  let drivers = null;                    // for the page, as it was told last
  /** Whoever has just mended what was missing opens the setup again. On a small computer this may take a while. */
  async function askForDrivers() {
    drivers = driversForPage(await player.listDrivers(), await player.availableDrivers());
  }

  // Two people may be at it at the same time. Whoever saves says which state
  // their changes were made to, so nobody undoes the other's without knowing. A
  // scan is a change too, so the layout is part of it. Two trees never have the same.
  const opened = `${id}-${Date.now().toString(36)}`;
  let saves = 0;
  const revision = () => `${opened}-${saves}-${strings().length}-${hashOf(layout())}`;
  const isMeasured = () => !!layout() && !layout().guessed;
  const present = () => ({
    revision: revision(),
    strings: strings(),
    drivers,
    wound: layout()?.wound ?? null,
    measured: isMeasured(),
    unmeasured: (layout()?.strings ?? []).flatMap((string, i) => (string.guessed ? [i] : [])),
  });

  const refused = (i, key, reason, tree) => new Refused(400, 'string', { string: i, key, tree, reason });
  /** Lights hang on one tree only. Somebody has to say that they hang here now. */
  function refuseThoseElsewhere(given, entries) {
    entries.forEach((entry, i) => {
      const tree = given[i].move === true ? undefined : elsewhere(entry);
      if (tree) throw refused(i, 'elsewhere', 'it is on another tree', tree);
    });
  }
  /** For each of these entries the other tree on which a string uses a part of the same controller, or nothing. A string
   * that is one of these comes over here, and so makes way there. */
  async function whoIsInTheWay(entries) {
    const others = onOtherTrees();
    const staying = others.flatMap(({ id: tree, strings: hung }) => hung.map(string => ({ tree, string })))
      .filter(({ string }) => !entries.some(one => sameLights(one, string)));
    const overlaps = await player.findOverlaps([...entries, ...staying.map(({ string }) => string)]);
    // Somebody may have set up another tree meanwhile.
    if (hashOf(others) !== hashOf(onOtherTrees())) return whoIsInTheWay(entries);
    const first = entries.length;
    return entries.map((_, i) => staying[overlaps[i].find(n => n >= first) - first]?.tree);
  }
  /** Whether the strings or the layout are others by now. If this one is not played any more the whole tree is another
   * one: it was restored from a file meanwhile. */
  const isChanged = known => known !== revision() || !isPlayed();

  async function save({ revision: known, strings: given, wound, anew }) {
    if (!drivers) await askForDrivers();
    const { entriesOf } = await openEntryCheck(player), entries = await entriesOf(given);
    const leds = entries.map(ledsOf), isWoundAnew = !!wound && entries.length > 0, inTheWay = await whoIsInTheWay(entries);
    // From here on nothing waits, so nobody can come in between: another page may be setting up the same lights.
    refuseThoseElsewhere(given, entries);
    inTheWay.forEach((tree, i) => {
      if (tree) throw refused(i, 'overlaps', 'a string of another tree has a part of it', tree);
    });
    if (areTooMany(leds)) throw new Refused(400, 'too many LEDs');
    if (isChanged(known)) throw new Refused(409, 'changed meanwhile', { now: present() });
    // Measuring takes ten minutes: it is only thrown away for somebody who says so.
    if (isWoundAnew && isMeasured() && anew !== true) throw new Refused(409, 'measured', { now: present() });
    // The layout is only made anew if somebody says how it is wound. Otherwise
    // every string takes its points along, wherever it is in the order now.
    const old = layout(), carried = old && carryOver(old, strings(), entries);
    const playing = hang(entries, isWoundAnew ? layoutWound(tidyWound(wound), leds) : carried);
    saves++;
    await playing;
    log(`set up: ${entries.length} strings, ${leds.join(' + ') || 0} LEDs`);
    return present();
  }

  /** False if the string does not answer. */
  async function blink(given) {
    const { entryOf } = await openEntryCheck(player), entry = await entryOf(given);
    return player.blink(id, entry);
  }
  /** `address` undefined: everywhere. Each with the other tree that it hangs on. */
  async function search(address) {
    const { found, port_taken: isPortTaken } = await player.searchLights({ address });
    return { found: found.map(one => ({ ...one, tree: elsewhere(one) })), port_taken: isPortTaken };
  }

  // ------------------------------------------------- lights that know where their LEDs are
  /** For each string its map, null for one that has none. */
  async function askForMaps() {
    const maps = await player.measuredPoints(id);
    return strings().map((entry, i) => (isMapFor(maps[i], ledsOf(entry)) ? maps[i].slice(0, ledsOf(entry)) : null));
  }
  const numbersOf = (maps, isMeant) => maps.flatMap((map, i) => (map && isMeant(map) ? [i] : []));
  /** Which strings know it, and which only as seen from one side: that does not help. */
  async function whoKnows() {
    const maps = await askForMaps();
    return { known: numbersOf(maps, map => !isFlat(map)), flat: numbersOf(maps, isFlat) };
  }
  /** Their maps count from now on. The other strings stay where they are. */
  async function takeMaps({ revision: known, anew }) {
    if (!drivers) await askForDrivers();
    const maps = (await askForMaps()).map(map => (map && !isFlat(map) ? map : null));
    if (isChanged(known)) throw new Refused(409, 'changed meanwhile', { now: present() });
    if (!maps.some(Boolean)) throw new Refused(409, 'no map');
    const old = layout(), isGuessed = i => !isMeasured() || !!old.strings[i].guessed;
    const wouldBeLost = maps.some((map, i) => map && !isGuessed(i));
    if (wouldBeLost && anew !== true) throw new Refused(409, 'measured', { now: present() });
    const next = places().strings.map(({ points }, i) => {
      if (maps[i]) return { points: fitted(maps[i], points, old?.wound?.clockwise) };
      return { points, ...(isGuessed(i) && { guessed: true }) };
    });
    place({ strings: next, ...(old?.wound && { wound: old.wound }) });
    log(`${maps.filter(Boolean).length} strings are where their own map says`);
    return present();
  }

  /** A handler for what needs the lights. */
  const withLights = handler => request => {
    if (!isPlayed()) throw new Refused(409, 'the lights are not played from here');
    return handler(request);
  };
  return {
    async 'GET setup'() {
      await askForDrivers();
      return present();
    },
    'POST setup': withLights(({ body }) => save(body)),
    'GET setup/maps': withLights(whoKnows),
    'POST setup/maps': withLights(({ body }) => takeMaps(body)),
    'POST setup/search': withLights(async ({ body: { address } }) => {
      if (address !== undefined && !await isAtHome(address)) throw new Refused(400, 'address');
      return search(address);
    }),
    'POST setup/blink': withLights(async ({ body }) => {
      const hasAnswered = await blink(body).catch(e => {
        throw new Refused(400, 'string', { key: e.key ?? null, reason: e.message });
      });
      if (!hasAnswered) throw new Refused(409, 'no answer');
      return { ok: true };
    }),
  };
}
