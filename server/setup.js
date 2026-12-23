/* Setting up the lights of one tree from the page: which strings hang on it, in
 * which order, and how they are wound.
 */
import { createHash } from 'node:crypto';
import dns from 'node:dns/promises';
import { findDrivers, placeOf } from '../drivers/index.js';
import naturalTree from '../web/trees/natural.js';
import { withLimits } from '../common/driver-limits.js';
import { log } from '../common/log.js';
import { MOST_STRINGS, aboutDrivers, entryOf, isAddress } from './entries.js';
import { Refused } from './http.js';
import { openLightsAround } from './lights-around.js';
import { fitted, isFlat, isMapFor } from './lights-map.js';
import { carryOver, ledsOf, sameLights } from './points.js';

const MOST_LEDS_TOGETHER = 5000;
const MOST_TURNS = 60, MOST_SEEDS = 9999;

/** Whether this address, or the computer with this name, exists on the network at all. */
const isSomewhere = address =>
  dns.lookup(address).then(
    () => true,
    () => false,
  );

/** What a person can say about how the strings are wound: the settings of
 * naturalTree, and those of the sample a tree was made from. What they did not
 * say about the direction the scan asks later. */
function tidyWound({ turns, from, clockwise, stacked, regular, seed }) {
  const isSeed = Number.isInteger(seed) && seed >= 1 && seed <= MOST_SEEDS;
  return {
    ...(turns >= 1 && turns <= MOST_TURNS && { turns }),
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

/** Resolves to what the page can ask for the setup: request -> handler (http.js).
 *
 * id                     of the tree
 * strings()              the strings set up so far, as in strings.json
 * layout()               the stored layout, or null
 * places()               where the LEDs are on it, as it is played: never null
 * place(layout)          has them somewhere else from now on; the layout before can be gone back to
 * supervisor()           plays on them (keeper.js), null while the lights are not played from here
 * elsewhere(string)      the other tree of this home that has it: { id, blink() }, or nothing
 * onOtherTrees()         what hangs on the others: [{ id, strings }]
 * hang(strings, layout)  puts them on this tree and takes them off the others: all of it, or an error and nothing
 *                        has changed. Resolves when they play here
 */
export async function openSetup({ id, strings, layout, places, place, supervisor, elsewhere, onOtherTrees, hang }) {
  const drivers = withLimits(await findDrivers(log));
  const around = openLightsAround({ drivers, treeOf: string => elsewhere(string)?.id });
  let about = await aboutDrivers(drivers);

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
    drivers: about,
    wound: layout()?.wound ?? null,
    measured: isMeasured(),
    unmeasured: (layout()?.strings ?? []).flatMap((string, i) => (string.guessed ? [i] : [])),
  });

  /** The entries for what the page says, or Refused: number `string` cannot be used, because of `key`. */
  async function entriesOf(given) {
    if (!Array.isArray(given) || given.length > MOST_STRINGS) throw new Refused(400, 'strings');
    const entries = [];
    const refused = (i, key, reason, more) => new Refused(400, 'string', { string: i, key, ...more, reason });
    for (const [i, one] of given.entries()) {
      const entry = await entryOf(one, drivers).catch(e => {
        throw refused(i, e.key ?? null, e.message);
      });
      const isTwice = !!entry.address && entries.some(other => isAt(entry, other));
      if (isTwice) throw refused(i, 'twice', 'it is in the list twice');
      if (entries.some(other => isInTheWay(entry, other))) throw refused(i, 'overlaps', 'another string has a part of it');
      entries.push(entry);
    }
    // Lights hang on one tree only. Somebody has to say that they hang here now.
    for (const [i, entry] of entries.entries()) {
      const theirs = given[i].move === true ? null : elsewhere(entry);
      if (theirs) throw refused(i, 'elsewhere', 'it is on another tree', { tree: theirs.id });
    }
    for (const [i, entry] of entries.entries()) {
      const theirs = onOtherTrees().find(({ strings: hung }) => hung.some(other => staysInTheWay(other, entry, entries)));
      if (theirs) throw refused(i, 'overlaps', 'a string of another tree has a part of it', { tree: theirs.id });
    }
    return entries;
  }
  /** A string of another tree that is one of these `entries` comes over here, and so makes way there. */
  const staysInTheWay = (other, entry, entries) => (
    isInTheWay(entry, other) && !entries.some(one => sameLights(one, other))
  );
  const isAt = (a, b) => placeOf(a) === placeOf(b);
  /** Whether two strings would write over each other, as far as their driver knows. */
  function isInTheWay(a, b) {
    const { occupies } = drivers.find(driver => driver.id === a.driver);
    return !!occupies && a.driver === b.driver && occupies(a).some(part => occupies(b).includes(part));
  }

  async function save({ revision: known, strings: given, wound, anew }) {
    const entries = await entriesOf(given), leds = entries.map(ledsOf), isWoundAnew = !!wound && entries.length > 0;
    if (leds.reduce((sum, count) => sum + count, 0) > MOST_LEDS_TOGETHER) throw new Refused(400, 'too many LEDs');
    // From here on nothing waits, so nobody can come in between.
    if (known !== revision()) throw new Refused(409, 'changed meanwhile', { now: present() });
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
    const entry = await entryOf(given, drivers), i = strings().findIndex(string => isAt(string, entry));
    if (i >= 0) return supervisor().blink(i);
    const theirs = elsewhere(entry);
    if (theirs) return theirs.blink();
    const isHung = () => !!elsewhere(entry) || strings().some(string => isAt(string, entry));
    return around.blink(entry, isHung);
  }

  // ------------------------------------------------- lights that know where their LEDs are
  /** For each string its map, null for one that has none. */
  function askForMaps() {
    return Promise.all(strings().map(async (entry, i) => {
      const map = await supervisor().pointsOf(i).catch(() => null), leds = ledsOf(entry);
      return isMapFor(map, leds) ? map.slice(0, leds) : null;
    }));
  }
  const numbersOf = (maps, isMeant) => maps.flatMap((map, i) => (map && isMeant(map) ? [i] : []));
  /** Which strings know it, and which only as seen from one side: that does not help. */
  async function whoKnows() {
    const maps = await askForMaps();
    return { known: numbersOf(maps, map => !isFlat(map)), flat: numbersOf(maps, isFlat) };
  }
  /** Their maps count from now on. The other strings stay where they are. */
  async function takeMaps({ revision: known, anew }) {
    const maps = (await askForMaps()).map(map => (map && !isFlat(map) ? map : null));
    if (known !== revision()) throw new Refused(409, 'changed meanwhile', { now: present() });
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
    if (!supervisor()) throw new Refused(409, 'the lights are not played from here');
    return handler(request);
  };
  return {
    async 'GET setup'() {
      // Whoever has just mended what was missing opens the setup again.
      about = await aboutDrivers(drivers);
      return present();
    },
    'POST setup': withLights(({ body }) => save(body)),
    'GET setup/maps': withLights(whoKnows),
    'POST setup/maps': withLights(({ body }) => takeMaps(body)),
    'POST setup/search': withLights(async ({ body: { address } }) => {
      if (address === undefined) return around.search();
      if (!isAddress(address) || !(await isSomewhere(address))) throw new Refused(400, 'address');
      return around.askAt(address);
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
