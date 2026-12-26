/* What comes from another light program just now, in words: from `received` in the
 * state (docs/api/openapi.json). */

/** Why its pictures are not seen, and what is said about it. */
const WHY = {
  chosen: 'programs.chosen',
  flashing: 'programs.flashing',
  lights: 'programs.lights_off',
  code: 'programs.code',
  measuring: 'programs.measuring',
  moment: 'programs.moment',
  'light show': 'programs.light_show',
};
const TROUBLE = { 'port taken': 'programs.port_taken', flood: 'programs.flood', failed: 'programs.failed' };
/** These last until the program stops for a moment, or somebody says otherwise. */
const LASTING = ['chosen', 'flashing'];

/** Whether it sends for as many LEDs as there are, else what to do about it. */
function aboutLeds({ sent, leds }) {
  if (!sent) return [];
  if (sent.first > 0) return [['programs.starts_late', { first: sent.first + 1 }]];
  if (sent.leds < leds) return [['programs.too_few', { sent: sent.leds, leds }]];
  if (sent.leds > leds) return [['programs.too_many', { sent: sent.leds, leds }]];
  return [];
}
/** { texts, canResume }: `texts` are [key, values], the most important one first. */
export function arriving(received) {
  const { trouble, from, why } = received;
  if (trouble) return { texts: [[TROUBLE[trouble] ?? TROUBLE.failed]], canResume: false };
  if (!from) return { texts: [['programs.nothing']], canResume: false };
  const first = [WHY[why] ?? 'programs.plays', { from }];
  return { texts: [first, ...aboutLeds(received)], canResume: LASTING.includes(why) };
}
