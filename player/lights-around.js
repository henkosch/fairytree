/* Lights on the network that may not hang on any tree yet: finds them, and lets
 * one blink so its owner sees which it is. */
import { now, sleep } from '../shared/node/clock.js';
import { log } from '../shared/node/log.js';

const SEARCH_MS = 3000, ASK_MS = 1500;
const ASKED = 3;                         // so often whether they are on, if only that answer gets lost
const BLINK_S = 4, BLINKS_PER_S = 2, STEP_MS = 100;
const BLINK_BRIGHTNESS = 160;

/** `drivers`: all there are, or a promise of them. */
export function openLightsAround(drivers) {
  let searching = null;
  let blinking = Promise.resolve();

  /** Asks all drivers, everywhere or at one address: { found, port_taken }. */
  async function ask(where) {
    let isPortTaken = false;
    const lists = await Promise.all((await drivers).map(async driver => {
      try {
        const found = await driver.discover(where);
        // A driver that somebody wrote may answer anything: what JSON cannot hold does not get out.
        return JSON.parse(JSON.stringify(found.map(one => ({ driver: driver.id, ...one }))));
      } catch (e) {
        if (e.code === 'EADDRINUSE') isPortTaken = true;
        else log(`search for ${driver.id}:`, e.message);
        return [];
      }
    }));
    return { found: lists.flat(), port_taken: isPortTaken };
  }
  /** Whether they answer, and whether they are on: what is not known could not be put back afterwards. */
  async function howIs(light) {
    const { ok, on } = await light.health({ timeout: ASK_MS });
    let isOn = on;
    for (let i = 1; ok && light.switchOff && isOn === undefined && i < ASKED; i++) {
      ({ on: isOn } = await light.health({ timeout: ASK_MS }));
    }
    return { ok, wasOff: isOn === false };
  }
  /** Blinks for a few seconds and gives the lights back, switched off again if they were (`wasOff`); at once and as
   * they are when `isHung()` says that a tree has them now, for then its player has them, and nobody may switch them
   * off any more. */
  async function blinkNow(light, wasOff, isHung) {
    try {
      if (isHung()) return;
      await light.start();
      for (const end = now() + BLINK_S; now() < end && !isHung();) {
        const isDark = Math.floor((end - now()) * 2 * BLINKS_PER_S) % 2 === 1;
        light.paint(new Uint8Array(light.leds * 3).fill(isDark ? 0 : BLINK_BRIGHTNESS));
        await sleep(STEP_MS);
      }
      if (isHung()) return;
      if (wasOff && light.switchOff) await light.switchOff();
      else await light.stop();
    } finally {
      light.close();
    }
  }

  return {
    /** Two people pressing the button wait for the same search. */
    search() {
      searching ??= ask({ timeout: SEARCH_MS }).finally(() => {
        searching = null;
      });
      return searching;
    },
    askAt: address => ask({ timeout: ASK_MS, address }),
    /** Resolves to false if they do not answer. They blink after that, one after the other. */
    async blink(entry, isHung) {
      const its = (await drivers).find(driver => driver.id === entry.driver), light = await its.open(entry);
      const { ok, wasOff } = await howIs(light);
      if (!ok) {
        light.close();
        return false;
      }
      blinking = blinking.then(() => blinkNow(light, wasOff, isHung)).catch(e => log('blinking failed:', e.message));
      return true;
    },
  };
}
