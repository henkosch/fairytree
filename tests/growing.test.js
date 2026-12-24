/* The fir that grows beside the page (frontend/tree3d/growing.js), with a made-up
 * worker: who waits for it, a film, must not wait for ever. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { settled } from './help/wait.js';

const workers = [];
globalThis.Worker = class {
  constructor() {
    workers.push(this);
  }
  postMessage() {}
  terminate() {
    this.isOver = true;
  }
};
const { openGrowing } = await import('../frontend/tree3d/growing.js');

function openFir() {
  const fir = openGrowing({ place: () => [], remove() {}, needles: null, solid: null });
  const grow = () => fir.grow({ shape: null, leds: null, dress: null, base: 0 }, swap => swap());
  return {
    fir,
    grow,
    /** Another tree was chosen: what grows is given up, and that one grows instead. */
    growAnother() {
      fir.stop();
      grow();
    },
    /** The last piece of the newest one is there, and is put up. */
    finish() {
      workers.at(-1).onmessage({ data: 'grown' });
      fir.addNext();
    },
    /** Whether somebody who began to wait now is through. */
    waiter() {
      const waiter = { isThrough: false };
      fir.ready().then(() => {
        waiter.isThrough = true;
      });
      return waiter;
    },
  };
}

test('who waits for a fir is through when it has grown', async () => {
  const { grow, finish, waiter } = openFir();
  grow();
  const film = waiter();
  await settled();
  assert.equal(film.isThrough, false);
  finish();
  await settled();
  assert.equal(film.isThrough, true);
  const later = waiter();
  await settled();
  assert.equal(later.isThrough, true, 'it stands already');
});

test('if another tree is chosen meanwhile, that one is waited for', async () => {
  const { grow, growAnother, finish, waiter } = openFir();
  grow();
  const film = waiter();
  growAnother();
  await settled();
  assert.equal(film.isThrough, false);
  finish();
  await settled();
  assert.equal(film.isThrough, true);
  assert.ok(workers.at(-2).isOver);
});

test('if the other tree is lights alone, nobody waits any more', async () => {
  const { fir, grow, waiter } = openFir();
  grow();
  const film = waiter();
  fir.stop();
  await settled();
  assert.equal(film.isThrough, true);
});
