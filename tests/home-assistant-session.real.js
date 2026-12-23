/* The page in the frame of a pretended Home Assistant, whose cookie runs out while nobody looks. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { hasChrome, withChrome } from '../tools/lib/chrome.js';
import { openPretendedIngress } from './help/pretended-ingress.js';
import { start, stop } from './help/run-server.js';
import { eventually } from './help/wait.js';

const HOW = { skip: !hasChrome && 'there is no Chrome here (CHROME names its place)', timeout: 180000 };
const FRAME = `document.querySelector('iframe').contentWindow`;
const IS_READY = `!!document.querySelector('iframe')?.contentWindow.document.body?.classList.contains('ready')`;
const TROUBLE = `${FRAME}.document.querySelector('#trouble').textContent`;
/** The page of the app loses this when it is loaded again; and so does the outer one. */
const MARK = `window.wasHere = ${FRAME}.wasHere = true`;
const IS_SAME_PAGE = `!!${FRAME}.wasHere`;
/** A hidden page is not asked for: that is how the page itself notices. */
const look = isHidden => `(() => {
  const inside = ${FRAME}.document;
  Object.defineProperty(inside, 'hidden', { value: ${isHidden}, configurable: true });
  inside.dispatchEvent(new Event('visibilitychange'));
})()`;

/** `work(page, home)`: the page is open in the frame. */
async function inHomeAssistant(work) {
  const tree = await start();
  await tree.playing();
  const home = await openPretendedIngress(tree.port);
  try {
    await withChrome(
      async open => {
        const page = await open('/');
        await page.wait(IS_READY);
        await page.run(MARK);
        await work(page, home);
      },
      { home: home.url },
    );
  } finally {
    home.close();
    await stop(tree.server);
  }
}
/** Nobody looks for so long that the cookie is over, and then somebody does. */
async function comeBackLate(page, home) {
  await page.run(look(true));
  home.endSessions();
  const before = home.refused();
  await page.run(look(false));
  await eventually('the page has asked, and was refused', () => home.refused() > before, 20000);
}

test('who comes back late finds the page as it was, and it goes on when the cookie is new', HOW, () =>
  inHomeAssistant(async (page, home) => {
    await comeBackLate(page, home);
    await page.wait(`${TROUBLE}.startsWith('Home Assistant')`);
    assert.equal(await page.run(IS_SAME_PAGE), true, 'it was not loaded into a "401: Unauthorized"');

    await page.run('renew()');
    await page.wait(`${TROUBLE} === ''`);
    assert.equal(await page.run(IS_SAME_PAGE), true);
  }),
);

test('if the cookie stays away, the button loads Home Assistant again, and the page with it', HOW, () =>
  inHomeAssistant(async (page, home) => {
    await comeBackLate(page, home);
    await page.wait(`${FRAME}.document.querySelector('#reloadOuter').checkVisibility()`);
    await page.run(`${FRAME}.document.querySelector('#reloadOuter').click()`);
    await page.wait(`!window.wasHere && ${IS_READY}`);
    assert.equal(await page.run(TROUBLE), '');
  }),
);
