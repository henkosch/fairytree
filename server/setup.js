/* Setting up the lights from the page: looks for them on the network, lets one
 * blink, and puts the strings and the way they are wound into use.
 */
import { createHash } from 'node:crypto';
import { findDrivers } from '../drivers/index.js';
import { now, sleep } from '../common/clock.js';
import naturalTree from '../web/trees/natural.js';
import { jsonBody, send } from './http.js';
import { log } from '../common/log.js';
import { carryOver, ledsOf } from './places.js';

const MOST_STRINGS = 50, MOST_LEDS = 2000, MOST_LEDS_TOGETHER = 5000;
const SEARCH_MS = 3000, ASK_MS = 1500, BLINK_S = 4;

let opened = 0;                  // each tree has one of these: their revisions must differ

const isAddress = a => typeof a === 'string' && /^[\w.:-]{1,100}$/.test(a);
/** A driver's steps for its lights, by language, as far as they are texts. Without a language it is taken for English.
 * Whatever somebody's own driver has there, it must not keep the others from being set up. */
function helpOf(driver) {
  try {
    const { help } = driver, byLanguage = typeof help === 'string' || Array.isArray(help) ? { en: help } : help ?? {};
    return Object.fromEntries(Object.entries(byLanguage).map(([language, steps]) => [language, [steps].flat().filter(step => typeof step === 'string')]).filter(([, steps]) => steps.length));
  } catch (e) { return {}; }
}

/** What a person can say about how the strings are wound: the settings of
 * naturalTree, and those of the sample a tree was made from. What they did not say about the direction the scan asks later. */
function tidyWound(wound) {
  const { turns, from, clockwise, stacked, regular, seed } = wound || {};
  return { ...(turns >= 1 && turns <= 60 ? { turns } : {}), from: from === 'top' ? 'top' : 'bottom', stacked: stacked === true, ...(typeof clockwise === 'boolean' ? { clockwise } : {}), ...(regular === true && { regular }), ...(Number.isInteger(seed) && seed >= 1 && seed <= 9999 && { seed }) };
}

/** Answers /api/setup and /api/setup/ACTION.
 *
 * strings()              the strings set up so far, as in strings.json
 * layout()               the stored layout, or null
 * tree()                 the supervisor
 * apply(strings, layout, free) saves both and puts them on the tree, once `free` resolved
 * elsewhere(string)      the other tree of this home that has it: { id, blink() }, or nothing
 * take(strings)          takes these from the other trees; resolves when their players let go
 */
export async function openSetup({ strings, layout, tree, apply, elsewhere = () => undefined, take = () => undefined }) {
  const drivers = await findDrivers(log), driverOf = config => drivers.find(d => d.id === config?.driver);

  // Two people may be at it at the same time. Whoever saves says which state
  // their changes were made to, so nobody undoes the other's without knowing. A
  // scan is a change too, so the layout is part of it.
  const born = Date.now().toString(36) + (opened++ || '');
  let saves = 0;
  const isMeasured = () => !!layout() && !layout().guessed;
  const present = () => ({
    revision: `${born}-${saves}-${strings().length}-${createHash('sha256').update(JSON.stringify(layout())).digest('hex').slice(0, 12)}`,
    strings: strings(),
    drivers: drivers.map(driver => ({ id: driver.id, name: driver.name, settings: driver.settings, help: helpOf(driver) })),
    wound: layout()?.wound ?? null, measured: isMeasured(),
    unmeasured: (layout()?.strings ?? []).flatMap((s, i) => (s.guessed ? [i] : [])),
  });

  /** What is wrong with an entry: the setting, or `twice`, or null if only the driver knows. */
  const wrong = (key, message) => Object.assign(new Error(message), { key });
  /** An entry with only what its driver knows, or an error. */
  async function tidyString(given) {
    const driver = driverOf(given);
    if (!driver) throw wrong('driver', 'unknown kind of lights');
    const config = { name: String(given.name ?? '').trim().slice(0, 60), driver: driver.id };
    for (const { key, required } of driver.settings) {
      const value = given[key];
      if (value === undefined || value === null || value === '') {
        if (required) throw wrong(key, `${key} is missing`);
      } else if (!possible(key, value)) throw wrong(key, `${key} cannot be that`);
      else config[key] = value;
    }
    if (given.raw === true) config.raw = true;
    (await driver.open(config)).close();                 // the driver may know better
    return config;
  }

  const possible = (key, value) => (key === 'leds' ? Number.isInteger(value) && value >= 1 && value <= MOST_LEDS
    : key === 'address' ? isAddress(value) : Number.isFinite(value) || (typeof value === 'string' && value.length <= 200));

  let searching = null;
  /** Everybody's search at once; two people pressing the button wait for the same one. */
  const search = () => searching ??= look({ timeout: SEARCH_MS }).finally(() => { searching = null; });
  async function look(where) {
    let portTaken = false;
    const lists = await Promise.all(drivers.map(async d => {
      try { return (await d.discover(where)).map(f => ({ driver: d.id, ...f })); }
      catch (e) { if (e.code === 'EADDRINUSE') portTaken = true; else log(`search for ${d.id}:`, e.message); return []; }
    }));
    return { found: lists.flat().map(f => ({ ...f, tree: elsewhere(f)?.id })), port_taken: portTaken };
  }

  let blinking = Promise.resolve();
  /** False if the string does not answer. It blinks after the answer. */
  async function blink(given) {
    const config = await tidyString(given);
    const i = strings().findIndex(s => s.driver === config.driver && s.address === config.address);
    if (i >= 0) return tree().blink(i);
    const theirs = elsewhere(config);
    if (theirs) return theirs.blink();
    // Not one of ours yet, so nobody plays on it.
    const light = await driverOf(config).open(config);
    if (!(await light.health({ timeout: ASK_MS })).ok) { light.close(); return false; }
    // Saved meanwhile: then its player has it, and nobody may switch it off any more.
    const taken = () => !!elsewhere(config) || strings().some(s => s.driver === config.driver && s.address === config.address);
    blinking = blinking.catch(() => {}).then(async () => {
      try {
        if (taken()) return;
        await light.start();
        for (const end = now() + BLINK_S; now() < end && !taken();) {
          light.paint(new Uint8Array(light.leds * 3).fill(Math.floor((end - now()) * 4) % 2 ? 0 : 160));
          await sleep(100);
        }
        if (!taken()) await light.stop();
      } finally { light.close(); }
    });
    blinking.catch(e => log('blinking failed:', e.message));
    return true;
  }

  async function save({ revision, strings: given, wound, anew }) {
    if (!Array.isArray(given) || given.length > MOST_STRINGS) return [400, { error: 'strings' }];
    const wanted = [];
    for (const [i, one] of given.entries()) {
      try { wanted.push(await tidyString(one)); } catch (e) { return [400, { error: 'string', string: i, key: e.key ?? null, reason: e.message }]; }
      const { driver, address } = wanted[i];
      if (address && wanted.findIndex(s => s.driver === driver && s.address === address) < i) return [400, { error: 'string', string: i, key: 'twice', reason: 'it is in the list twice' }];
    }
    // Lights hang on one tree only. Somebody has to say that they hang here now.
    for (const [i, one] of wanted.entries()) {
      const theirs = given[i].move !== true && elsewhere(one);
      if (theirs) return [400, { error: 'string', string: i, key: 'elsewhere', tree: theirs.id, reason: 'it is on another tree' }];
    }
    const leds = wanted.map(ledsOf);
    if (leds.reduce((a, n) => a + n, 0) > MOST_LEDS_TOGETHER) return [400, { error: 'too many LEDs' }];
    // From here on nothing waits, so nobody can come in between.
    if (revision !== present().revision) return [409, { error: 'changed meanwhile', now: present() }];
    // Measuring takes ten minutes: it is only thrown away for somebody who says so.
    if (wound && wanted.length && isMeasured() && anew !== true) return [409, { error: 'measured', now: present() }];
    saves++;
    // The layout is only made anew if somebody says how it is wound. Otherwise
    // every string takes its points along, wherever it is in the order now.
    const how = wound && tidyWound(wound), old = layout();
    // Taken away there before it is put here: never on two trees.
    const free = take(wanted);
    await apply(wanted, how && wanted.length ? { ...naturalTree({ leds, ...how, smooth: how.regular }), wound: how, guessed: true } : old && carryOver(old, strings(), wanted), free);
    log(`set up: ${wanted.length} strings, ${leds.join(' + ') || 0} LEDs`);
    return [200, present()];
  }

  return (req, res, action) => {
    if (req.method === 'GET' && action === '') return send(res, 200, present());
    if (req.method !== 'POST') return send(res, 404, { error: 'unknown' });
    if (!tree()) return send(res, 409, { error: 'the lights are not played from here' });
    return jsonBody(req, res, async body => {
      if (action === '') return send(res, ...await save(body));
      if (action === 'search') return body.address === undefined || isAddress(body.address) ? send(res, 200, await (body.address ? look({ timeout: ASK_MS, address: body.address }) : search())) : send(res, 400, { error: 'address' });
      if (action === 'blink') {
        let answered;
        try { answered = await blink(body); } catch (e) { return send(res, 400, { error: 'string', key: e.key ?? null, reason: e.message }); }
        return answered ? send(res, 200, { ok: true }) : send(res, 409, { error: 'no answer' });
      }
      send(res, 404, { error: 'unknown' });
    });
  };
}
