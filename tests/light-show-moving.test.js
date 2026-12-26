/* Somebody moves through a light show, and somebody else chooses something else meanwhile: what the page asks for
 * (frontend/panels/light-shows/moving.js, frontend/data/light-show-requests.js), without a page and without a server. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { lightShowRequests } from '../frontend/data/light-show-requests.js';
import { openMoving } from '../frontend/panels/light-shows/moving.js';

const CHANGED = Object.assign(new Error('409'), { refused: true, reason: 'changed meanwhile' });
/** `news` is the show on the tree as the page knows it, `asked` what it has asked for. With `answers(what)` the server
 * may refuse. */
function openPage(news = null) {
  const page = { news, asked: [], drawn: 0, answers: () => {} };
  const ask = async (...what) => {
    page.asked.push(what);
    page.answers(what);
  };
  page.line = openMoving({
    itself: () => page.news,
    async still(at_s, { begins }) {
      await ask('still', at_s, begins);
      page.news = { phase: 'paused', from_s: at_s };
    },
    playOn: isPlaying => ask('play', isPlaying),
    every_ms: () => 1,
    ended() {},
    draw: () => page.drawn++,
  });
  page.pass = async at_s => {
    page.line.pass(at_s);
    await new Promise(done => setTimeout(done, 20));
  };
  return page;
}

test('only the first picture puts a show on, and none at all if it was on already', async () => {
  const page = openPage();
  await page.pass(1);
  await page.pass(2);
  await page.line.go(3);
  assert.deepEqual(page.asked, [['still', 1, true], ['still', 2, false], ['still', 3, false]]);
  await page.pass(4);
  assert.deepEqual(page.asked.at(-1), ['still', 4, false]);
  assert.equal(page.drawn, 1);
});
test('the server says that somebody has chosen something else: nothing more is asked for until the line is moved anew', async () => {
  for (const phase of ['paused', 'playing']) {
    const page = openPage({ phase, from_s: 0 });
    await page.pass(1);
    page.answers = () => {
      throw CHANGED;
    };
    await page.pass(2);
    await page.pass(3);
    await page.line.go(4);
    assert.deepEqual(page.asked, [['still', 1, false], ['still', 2, false]], phase);
    page.news = null;
    page.answers = () => {};
    await page.pass(5);
    assert.deepEqual(page.asked.at(-1), ['still', 5, true], 'whoever moves it again wants it');
  }
});
test('a show that played does not go on playing if the news say that it is gone', async () => {
  const page = openPage({ phase: 'playing', from_s: 0 });
  await page.pass(1);
  page.news = null;
  await page.line.go(1);
  assert.deepEqual(page.asked, [['still', 1, false]]);
});

test('only for a show that is not on yet a picture may take long: another one that gets lost is given up soon', async t => {
  const waits = [];
  t.mock.method(globalThis, 'fetch', async () => Response.json({ ok: true }));
  t.mock.method(AbortSignal, 'timeout', ms => {
    waits.push(ms);
    return new AbortController().signal;
  });
  const lightShows = lightShowRequests({ change() {}, look() {}, ofTree: path => path, toChosen: path => path });
  await lightShows.still('evening', 1, { begins: true });
  await lightShows.still('evening', 2);
  assert.deepEqual(waits, [600000, 5000]);
});
