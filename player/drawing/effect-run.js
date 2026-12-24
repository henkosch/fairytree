/* What makes the pictures of an effect, wherever the effect came from. This is
 * the only place that asks: what comes with the program is drawn right here,
 * everything else in a sandbox (sandbox.js).
 *
 * @typedef {object} Run  an effect on a tree
 * @property {number[]} leds  how many LEDs each string has
 * @property {Promise<{mood, sound, defaults, titles, stories}>} ready  what the code says about itself, or what is
 *   wrong with it
 * @property {(from: number, count: number, params: object, how?: {fps?: number, string?: number, to?: object}) =>
 *   Promise<{frames: Uint8Array, ms: number}>} frames
 *   `count` pictures from number `from` on, `fps` (30) of them for each second of the show: r, g, b of every LED,
 *   string after string, or those of one `string` (1, 2, ...) only. An effect that moves to sound gets
 *   what a microphone hears with `to` (effects/engine/effect-host.js), or the made-up rhythm. `ms` is what one took to
 *   work out
 * @property {(how: {string: number, fps: number, params: object, seconds: () => number, start: number, heard: object,
 *   mayFlash: () => boolean}) => Play} play   `heard` is what the microphone hears (effects/engine/hearing/heard.js) on
 *   the clock on which the show began at `start`
 * @property {(reason?: string) => void} close
 * @property {Error|null} closed  why there are no more pictures, once there are none
 *
 * @typedef {object} Play  the same for one string, picture by picture, while the clock runs
 * @property {Promise<void>} ready  it can begin; an error if the effect makes a mistake at once
 * @property {(second: number) => number[][]} at  the picture for a second of the show, an [r, g, b] for every LED.
 *   Throws if the effect made a mistake instead
 * @property {(params: object) => Promise<void>} tune  other settings. An error if they do not work: then the
 *   ones before go on
 * @property {() => void} close
 *
 * Mistakes are errors with a `problem`: { message, reason, values, file, line, at }, as far as something is known.
 * The page has the same for the code of the effect editor: frontend/sandbox/box.js.
 */
import { layoutInUse, runOf } from './built-in-effects.js';
import { openSandbox } from './sandbox.js';

/** `code` is the text of an effect somebody wrote (server/shows/own-effect-files.js); without it `effect` is the id of
 * one of ours. It is drawn on the tree of that `layout`, or on the one in use. `background` and `patience_s` are for
 * the sandbox.
 * @returns {Run} */
export function openEffectRun({ effect, code }, { layout = layoutInUse(), ...how } = {}) {
  return code ? openSandbox(code, layout, how) : runOf(effect, layout);
}
