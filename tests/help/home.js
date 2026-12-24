/* A home for one test, with the player it needs, in this process: nothing is started as long as no strings are set. */
import { openPlayer } from '../../player/index.js';
import { openHome } from '../../server/trees/home.js';

/** The home of a data folder; nothing is played from there. */
export function homeOf(store) {
  const player = openPlayer({ onEvent: event => home.hear(event) });
  const home = openHome(store, { version: '1.0.0', plays: false, player });
  return home;
}
