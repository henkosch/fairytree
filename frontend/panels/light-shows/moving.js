/* Somebody moves the line in the picture of a show (seek-bar.js): each place is seen on the lights at once, and the show
 * stands still there. One that was playing plays on from where the line is let go, and so does one that is just being made
 * ready: that has no pictures yet.
 * If somebody chooses something else meanwhile, that counts: only the first picture puts a show on, and whatever comes
 * later is refused by the server if the show is not on any more. Until the line is moved the next time nothing is sent then.
 */
import { openSampler } from '../../data/sampler.js';

/** Somebody has chosen something else: nobody is told, for that is seen. */
export const CHANGED = 'changed meanwhile';
const LOOK_MS = 100, NEWS_MS = 1500;     // until the news of a jump is here, too
const SAME_S = 0.05;                     // a show stands at whole pictures

/** Waits for the news, but not for long: somebody else may have chosen something. */
async function waitForNews(isTrue) {
  const until = performance.now() + NEWS_MS;
  while (!isTrue() && performance.now() < until) await new Promise(done => setTimeout(done, LOOK_MS));
}

/**
 * itself()        the show on this tree, as the news has it; null if it is not on
 * still(at_s, { begins })   puts that picture of it on the lights; only if it `begins`, also one that is not on
 * playOn(isPlaying)   has it go on from where the line is; whether it played when somebody began to move the line
 * every_ms()      the least time from one picture to the next
 * ended(why)      the line was let go, and why a picture was refused, or null
 * draw()          everything is as it is to stay
 * Returns { pass, go } for the seek bar.
 */
export function openMoving({ itself, still, playOn, every_ms, ended, draw }) {
  /** While somebody moves the line:
   *   isPlaying, isComing   how the show was before; the second one: it has no pictures yet
   *   playsOn               whether it plays when the line is let go
   *   begins                whether the next picture puts it on */
  let moving = null;
  let moves = 0;
  const sampler = openSampler({
    async send(at_s) {
      const mine = moving;
      await still(at_s, { begins: mine.begins });
      mine.begins = false;
    },
    every_ms,
  });
  function beginMoving() {
    const show = itself(), isPlaying = show?.phase === 'playing', isComing = ['making', 'loading'].includes(show?.phase);
    return { isPlaying, isComing, playsOn: isPlaying || isComing || !!show?.gets_song, begins: show === null };
  }
  return {
    pass(at_s) {
      moves++;
      moving ??= beginMoving();
      if (!moving.isComing) sampler.offer(at_s);
    },
    /** Resolves when the show is there: the line would jump back otherwise. */
    async go(at_s) {
      const number = ++moves, mine = moving ??= beginMoving(), { isPlaying, playsOn } = mine;
      if (!playsOn) sampler.offer(at_s);
      const why = await sampler.finish();
      ended(why);
      const isOver = !!why?.refused || (playsOn && !itself());
      if (isOver && moving === mine) moving = null;
      if (number !== moves) return;      // the line is moved once more
      if (!isOver) {
        if (playsOn) await playOn(isPlaying);
        await waitForNews(() => itself()?.phase === (playsOn ? 'playing' : 'paused') && Math.abs(itself().from_s - at_s) < SAME_S);
      }
      if (number !== moves) return;
      moving = null;
      draw();
    },
  };
}
