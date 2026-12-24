/* The microphone of this page for its meters, many times a second while one of them is seen. */
import { openShared } from '../../data/shared-stream.js';

const EVERY_MS = 50;

/** `take()` returns what the microphone has given since it was called last, null for nothing. Returns watch(see), which
 * returns what ends that. */
export const openMeterFeed = take =>
  openShared(tellAll => {
    // What was loud while nobody looked is not what is heard now.
    take();
    const looking = setInterval(() => {
      const sound = take();
      if (sound) tellAll(sound);
    }, EVERY_MS);
    return () => clearInterval(looking);
  });
