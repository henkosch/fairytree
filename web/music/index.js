/* The effects that follow music. They are not among the usual ones, for those draw
 * the same everywhere at the same moment, and these depend on what one microphone
 * hears: no other computer could draw them. So only the page that listens draws
 * them, and sends the finished pictures (docs/contracts/music.md).
 */
import { strings } from '../effects/draw.js';
import bassDrop from './effects/bass_drop.js';
import disco from './effects/disco.js';
import embers from './effects/embers.js';
import equalizer from './effects/equalizer.js';
import lanterns from './effects/lanterns.js';
import marbles from './effects/marbles.js';
import planes from './effects/planes.js';
import ripples from './effects/ripples.js';
import swingingPlanes from './effects/swinging_planes.js';
import whirl from './effects/whirl.js';

/** In the order in which the page shows them: the last four are parties. */
export const MUSIC_EFFECTS = [
  ripples, embers, whirl, marbles, lanterns, planes, equalizer, bassDrop, disco, swingingPlanes,
];
export const findMusicEffect = id => MUSIC_EFFECTS.find(effect => effect.id === id) ?? MUSIC_EFFECTS[0];

/** A picture of the tree in use (web/effects/draw.js): for each string an [r, g, b] for every LED. `time` is the
 * seconds since the music began, and `sound` what hearing.js says of this moment. */
export const drawMusic = (effect, time, sound) =>
  strings().map((_, i) => effect.colors(time, { ...effect.defaults, string: i + 1 }, sound));
