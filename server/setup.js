/* Setting up the lights from the page: looks for them on the network, lets one
 * blink, and puts the strings and the way they are wound into use.
 */
import { findDrivers } from '../drivers/index.js';
import { now, sleep } from '../player/clock.js';
import naturalTree from '../web/trees/natural.js';
import { jsonBody, send } from './http.js';
import { log } from './log.js';

const MOST_STRINGS = 50, MOST_LEDS = 2000, MOST_LEDS_TOGETHER = 5000;
const SEARCH_MS = 3000, ASK_MS = 1500, BLINK_S = 4;

/** What a person can say about how the strings are wound: the settings of naturalTree. */
function tidyWound(wound) {
  const { turns, from, clockwise, stacked } = wound || {};
  return { ...(turns >= 1 && turns <= 60 ? { turns } : {}), from: from === 'top' ? 'top' : 'bottom', clockwise: clockwise === true, stacked: stacked === true };
}

/** Answers /api/setup and /api/setup/ACTION.
 *
 * strings()             the strings set up so far, as in strings.json
 * layout()              the layout in use, or null
 * tree()                the supervisor
 * apply(strings, layout) saves both and puts them on the tree; layout undefined: as it was
 */
export async function openSetup({ strings, layout, tree, apply }) {
  const drivers = await findDrivers(log), driverOf = config => drivers.find(d => d.id === config?.driver);

  const present = () => ({
    strings: strings(),
    drivers: drivers.map(({ id, name, settings }) => ({ id, name, settings })),
    wound: layout()?.wound ?? null, measured: !!layout() && !layout().guessed,
  });

  /** An entry with only what its driver knows, or an error that says what is wrong with it. */
  async function tidyString(given) {
    const driver = driverOf(given);
    if (!driver) throw new Error('unknown kind of lights');
    const config = { name: String(given.name ?? '').trim().slice(0, 60), driver: driver.id };
    for (const { key, required } of driver.settings) {
      const value = given[key];
      if (value === undefined || value === null || value === '') {
        if (required) throw new Error(`${key} is missing`);
      } else if (key === 'leds' ? !(Number.isInteger(value) && value >= 1 && value <= MOST_LEDS) : !(Number.isFinite(value) || (typeof value === 'string' && value.length <= 200))) throw new Error(`${key} cannot be that`);
      else config[key] = value;
    }
    if (given.raw === true) config.raw = true;
    (await driver.open(config)).close();                 // the driver may know better
    return config;
  }

  let searching = null;
  /** Everybody's search at once; two people pressing the button wait for the same one. */
  const search = () => searching ??= look({ timeout: SEARCH_MS }).finally(() => { searching = null; });
  async function look(where) {
    let portTaken = false;
    const lists = await Promise.all(drivers.map(async d => {
      try { return (await d.discover(where)).map(f => ({ driver: d.id, ...f })); }
      catch (e) { if (e.code === 'EADDRINUSE') portTaken = true; else log(`search for ${d.id}:`, e.message); return []; }
    }));
    return { found: lists.flat(), port_taken: portTaken };
  }

  let blinking = Promise.resolve();
  async function blink(given) {
    const config = await tidyString(given);
    const i = strings().findIndex(s => s.driver === config.driver && s.address === config.address);
    if (i >= 0) return tree().blink(i);
    // Not one of ours yet, so nobody plays on it.
    blinking = blinking.catch(() => {}).then(async () => {
      const light = await driverOf(config).open(config);
      try {
        await light.health({ timeout: ASK_MS });
        await light.start();
        for (const end = now() + BLINK_S; now() < end;) {
          light.paint(new Uint8Array(light.leds * 3).fill(Math.floor((end - now()) * 4) % 2 ? 0 : 160));
          await sleep(100);
        }
        await light.stop();
      } finally { light.close(); }
    });
    blinking.catch(e => log('blinking failed:', e.message));
  }

  async function save({ strings: given, wound }) {
    if (!Array.isArray(given) || given.length > MOST_STRINGS) return [400, { error: 'strings' }];
    const wanted = [];
    for (const [i, one] of given.entries()) {
      try { wanted.push(await tidyString(one)); } catch (e) { return [400, { error: 'string', string: i, reason: e.message }]; }
      const { driver, address } = wanted[i];
      if (address && wanted.findIndex(s => s.driver === driver && s.address === address) < i) return [400, { error: 'string', string: i, reason: 'it is in the list twice' }];
    }
    const leds = wanted.map(s => s.leds ?? 200);
    if (leds.reduce((a, n) => a + n, 0) > MOST_LEDS_TOGETHER) return [400, { error: 'too many LEDs' }];
    // A measured layout is only replaced if somebody says how it is wound.
    const how = wound && tidyWound(wound);
    await apply(wanted, how && leds.length ? { ...naturalTree({ leds, ...how }), wound: how, guessed: true } : undefined);
    log(`set up: ${wanted.length} strings, ${leds.join(' + ') || 0} LEDs`);
    return [200, present()];
  }

  const isAddress = a => a === undefined || (typeof a === 'string' && /^[\w.:-]{1,100}$/.test(a));
  return (req, res, action) => {
    if (req.method === 'GET' && action === '') return send(res, 200, present());
    if (req.method !== 'POST') return send(res, 404, { error: 'unknown' });
    if (!tree()) return send(res, 409, { error: 'the lights are not played from here' });
    return jsonBody(req, res, async body => {
      if (action === '') return send(res, ...await save(body));
      if (action === 'search') return isAddress(body.address) ? send(res, 200, await (body.address ? look({ timeout: ASK_MS, address: body.address }) : search())) : send(res, 400, { error: 'address' });
      if (action === 'blink') { try { await blink(body); } catch (e) { return send(res, 400, { error: 'string', reason: e.message }); } return send(res, 200, { ok: true }); }
      send(res, 404, { error: 'unknown' });
    });
  };
}
