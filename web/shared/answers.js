/* What comes out of a fence (web/app/sandbox/frame.html, player/fence.js) was
 * made by code nobody has to trust. Everything that is used of it goes through
 * here. */
import { ownEffect } from './own-effects.js';
import { refusal } from './reasons.js';
import REASONS from '../locales/en/own.js';

const LONGEST = 20000, LONGEST_MESSAGE = 500;
const isObject = v => !!v && typeof v === 'object' && !Array.isArray(v);
function parsed(text) {
  if (typeof text !== 'string' || text.length > LONGEST) throw refusal('rules');
  let value;
  try {
    value = JSON.parse(text);
  } catch (e) { throw refusal('rules'); }
  if (!isObject(value)) throw refusal('rules');
  return value;
}
const whole = (v, most) => Number.isInteger(v) && v >= 1 && v <= most;

/** The settings a person can tune: numbers and colours with plain names, not too many. */
function plain(defaults) {
  if (!isObject(defaults)) return defaults;
  const fits = v => Number.isFinite(v) || (Array.isArray(v) && v.length === 3 && v.every(Number.isFinite));
  return Object.fromEntries(Object.entries(defaults).filter(([key, v]) => /^[A-Za-z]\w{0,39}$/.test(key) && fits(v)).slice(0, 60));
}

/** Pictures: exactly `bytes` colour values, and how long one took to compute, in ms. */
export function readFrames({ frames, ms }, bytes) {
  if (!(frames instanceof ArrayBuffer) || frames.byteLength !== bytes || !(ms >= 0 && ms < 1e6)) throw refusal('rules');
  return { frames: new Uint8Array(frames), ms };
}
/** What the code exports: { mood, defaults, titles, stories }, or an error that says what is missing.
 * Without a title it is called by its `id`. */
export function readEffect(told, id = 'own-') {
  const { isObject: good, colors, forString, defaults, title, story, mood } = parsed(told);
  const made = good === true ? { title, story, mood, defaults: plain(defaults), colors: colors === 'function' ? () => [] : undefined, ...(forString !== 'undefined' && { forString: forString === 'function' ? p => p : null }) } : null;
  const { effect, titles, stories } = ownEffect(id, { default: made });
  return { mood: effect.mood, defaults: effect.defaults, titles, stories };
}
/** A mistake in the code: { message, reason, values, line, column, at }, only what makes sense, and
 * `file` if it is one of these `files`. */
export function readProblem(problem, files = []) {
  const { message, reason, values, file, line, column, at, loop } = parsed(problem);
  return {
    message: typeof message === 'string' ? message.slice(0, LONGEST_MESSAGE) : '',
    ...(typeof reason === 'string' && Object.hasOwn(REASONS, reason) && { reason, values: Object.fromEntries(Object.entries(isObject(values) ? values : {}).slice(0, 5).map(([k, v]) => [k, String(v).slice(0, 100)])) }),
    ...(files.includes(file) && { file }),
    ...(whole(line, 1e6) && { line, column: whole(column, 1e6) ? column : 1 }),
    ...(whole(loop, 1e6) && { line: loop, column: 1, loop: true }),
    ...(Number.isFinite(at) && at >= 0 && { at }),
  };
}
