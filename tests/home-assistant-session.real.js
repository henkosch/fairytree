/* The page in the frame of a pretended Home Assistant, whose cookie runs out while nobody looks. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test, { after, before } from 'node:test';
import { hasChrome, withChrome } from '../tools/lib/chrome.js';
import { song } from '../tools/lib/made-up-song.js';
import { freePorts } from './help/fake-govee.js';
import { made, ports } from './help/made-up-tree.js';
import { openOurs, openPretendedDevice } from './help/pretended-device.js';
import { openPretendedIngress } from './help/pretended-ingress.js';
import { DATA, start, stop } from './help/run-server.js';
import { eventually, pause } from './help/wait.js';

const [port] = await freePorts();
process.env.GOVEE_PORTS = ports.join();
process.env.SOUND_AT = `127.0.0.1:${port}`;
const lamp = made(1);
before(async () => {
  await lamp.power();
  fs.mkdirSync(DATA, { recursive: true });
  const string = { driver: 'govee', address: lamp.address, id: lamp.id, leds: 100 };
  fs.writeFileSync(path.join(DATA, 'strings.json'), JSON.stringify([string]));
});
after(() => lamp.power(false));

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
  await pause(300); // by then it has let go of what came by itself
  home.endSessions();
  const refused = home.refused();
  await page.run(look(false));
  await eventually('the page has asked, and was refused', () => home.refused() > refused, 20000);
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

test('what comes by itself goes on, too, when the cookie is new', HOW, async t => {
  const device = await openPretendedDevice({ device: openOurs(song()), port });
  t.after(device.close);
  const meter = `${FRAME}.document.querySelector('.meters .meter')?.dataset.state`;
  await inHomeAssistant(async (page, home) => {
    await page.run(`${FRAME}.document.querySelector('[data-mood=sound]').click()`);
    await page.run(`${FRAME}.document.querySelector('#followMusic').click()`);
    await page.wait(`!!${FRAME}.document.querySelector('[data-who=device]')`);
    await page.run(`${FRAME}.document.querySelector('[data-who=device]').click()`);
    await page.wait(`!!${FRAME}.document.querySelector('.meters')`);
    await page.run(`${FRAME}.document.querySelector('.meters').scrollIntoView()`);
    await page.wait(`${meter} === 'hears'`);
    await comeBackLate(page, home);
    await page.wait(`${meter} === 'waiting'`);
    assert.equal(await page.run(IS_SAME_PAGE), true);
    await page.run('renew()');
    await page.wait(`${meter} === 'hears'`);
    assert.equal(await page.run(IS_SAME_PAGE), true);
  });
});
