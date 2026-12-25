/* The whole program on pretended controllers of every kind: found or described
 * on the page, played on, with the colours the page shows; and a WLED whose
 * plug is pulled in the middle of it comes back by itself. */
import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import { FakeDdp } from './help/fake-ddp.js';
import { FakeArtnet, FakeE131 } from './help/fake-dmx.js';
import { FakeWled } from './help/fake-wled.js';
import { freePorts } from './help/pretended-lights.js';
import { eventually, pause } from './help/wait.js';
import { find } from '../effects/engine/catalogue/catalogue.js';
import { drawer, useTree } from '../effects/engine/draw.js';

const [mdns, web, ddp, justDdp, sacn, node, reply] = await freePorts(7);
Object.assign(process.env, {
  WLED_PORTS: [mdns, web, ddp].join(),
  DDP_PORT: String(justDdp),
  SACN_PORT: String(sacn),
  ARTNET_PORTS: [node, reply].join(),
});
const { start } = await import('./help/run-server.js');

const AT = '127.0.0.2';
const RETURN_MS = 40000; // three questions in vain, and pauses of up to 10 s
// Each longer than one packet or one universe.
const wled = new FakeWled({ address: AT, ports: [mdns, web, ddp], leds: 700, name: 'Window' });
const plain = new FakeDdp({ address: AT, port: justDdp, leds: 500 });
const e131 = new FakeE131({ address: AT, port: sacn, leds: 400, universe: 3 });
const artnet = new FakeArtnet({ address: AT, ports: [node, reply], leds: 300, universe: 16 });
const all = { wled, ddp: plain, e131, artnet };

let tree;
before(async () => {
  for (const lights of Object.values(all)) await lights.power();
  tree = await start();
  await tree.playing();
});
after(() => Promise.all(Object.values(all).map(lights => lights.power(false))));

/** The last picture that all of them have shown, and when. */
const last = lights => lights.frames.at(-1);
const isPlaying = lights => lights.frames.length > 10 && performance.now() - last(lights).at < 500;

const FPS = 30;
/** How far a picture is from the one of the page that is most like it: the largest difference of a colour. Every
 * picture belongs to a whole number of thirtieths since the start of the show. */
function farFrom(rgb, draw, around_s) {
  let nearest = Infinity;
  const first = Math.max(0, Math.floor((around_s - 2) * FPS));
  for (let n = first; n < first + 4 * FPS; n++) {
    const colours = draw(n / FPS).flat();
    let far = 0;
    for (let i = 0; i < rgb.length && far < nearest; i++) {
      far = Math.max(far, Math.abs(rgb[i] - Math.min(255, Math.max(0, Math.round(colours[i])))));
    }
    nearest = Math.min(nearest, far);
  }
  return nearest;
}

test('what can be found is found, the rest is described, and all of them play', { timeout: 120000 }, async () => {
  const { found } = await tree.post('setup/search', {});
  assert.deepEqual(
    found.map(({ driver, address, leds }) => [driver, address, leds]).sort(),
    [
      ['artnet', AT, null],
      ['wled', AT, 700],
    ],
  );
  const of = id => found.find(one => one.driver === id);
  const { drivers, revision } = await tree.get('setup');
  assert.ok(!drivers.some(one => one.id === 'raspberry'), 'this is no Raspberry Pi');
  assert.deepEqual(
    drivers.filter(one => one.silent).map(one => one.id),
    ['ddp', 'e131'],
  );
  const strings = [
    { ...of('wled'), name: 'Window' },
    { driver: 'ddp', address: AT, leds: 500 },
    { driver: 'e131', address: AT, leds: 400, universe: 3 },
    { ...of('artnet'), leds: 300 },
  ];
  const answer = await tree.post('setup', { revision, strings, wound: { from: 'bottom', turns: 8 } });
  assert.equal(answer.status, 200, JSON.stringify(answer));
  assert.equal(answer.strings[3].universe, 16, 'as the node said it');
  await tree.playing();
  await eventually('all of them get pictures', () => Object.values(all).every(isPlaying));
  const state = await tree.state();
  assert.deepEqual(
    state.strings.map(({ ok, detail, unsure }) => [ok, detail, !!unsure]),
    [
      [true, '', false],
      [true, '', true],
      [true, '', true],
      [true, '', false],
    ],
  );
});

test('each one shows the colours of the page', { timeout: 120000 }, async () => {
  useTree(await tree.get('layout'));
  // One that moves fast, and one with many small lights.
  for (const id of ['rings', 'aurora_3d', 'candles']) {
    await tree.post('show', { id });
    await pause(4000); // the show before has faded out
    const { shown_s, show } = await tree.state();
    assert.equal(show.id, id);
    Object.values(all).forEach((lights, i) => {
      const draw = drawer(find(id).effect, find(id).params ?? {}, i + 1);
      const { rgb } = last(lights);
      assert.ok(rgb.some(v => v > 50), `${id}: there is light`);
      const far = farFrom(rgb, draw, shown_s);
      assert.equal(far, 0, `${id} on string ${i + 1}: ${far} from what the page shows`);
    });
  }
  for (const [id, lights] of Object.entries(all)) assert.deepEqual(lights.faults, [], id);
});

test('the plug of the WLED is pulled while it plays: it comes back by itself', { timeout: 120000 }, async () => {
  await wled.power(false);
  await eventually('noticed', async () => (await tree.state()).strings[0].detail === 'no answer', RETURN_MS);
  assert.ok(isPlaying(plain) && isPlaying(e131) && isPlaying(artnet), 'the others go on');
  wled.frames.length = 0;
  await wled.power();
  await eventually('it shows our pictures', () => wled.isLit && isPlaying(wled), RETURN_MS);
  await eventually('and that is known', async () => (await tree.state()).strings[0].playing, RETURN_MS);
});

test('a WLED that got another address is found by its MAC', { timeout: 120000 }, async () => {
  await wled.power(false);
  wled.address = '127.0.0.3';
  wled.frames.length = 0;
  await wled.power();
  await eventually('it plays there', () => isPlaying(wled), 2 * RETURN_MS);
  assert.equal((await tree.get('setup')).strings[0].address, '127.0.0.3');
});

test('two strings that would write over each other are refused, and so is what cannot be', async () => {
  const { revision, strings } = await tree.get('setup');
  const third = { driver: 'e131', address: AT, leds: 10 };
  const save = async more => tree.post('setup', { revision, strings: [...strings, more] });
  assert.deepEqual((({ status, key }) => [status, key])(await save({ ...third, universe: 3 })), [400, 'twice']);
  assert.deepEqual((({ status, key }) => [status, key])(await save({ ...third, universe: 4 })), [400, 'overlaps']);
  assert.deepEqual((({ status, key }) => [status, key])(await save({ ...third, universe: 0 })), [400, 'universe']);
  assert.equal((await tree.post('setup/blink', { ...third, universe: 9 })).status, 200, 'nobody can say that it did not');
});

test('what a string of one tree writes to is refused to those of another, unless that string moves', { timeout: 60000 }, async () => {
  const other = (await tree.post('tree', { name: 'Porch' })).saved;
  const save = async (...strings) => {
    const { revision } = await tree.get('setup', other);
    const { status, key, string, tree: whose } = await tree.post('setup', { revision, strings }, other);
    return [status, key, string, whose];
  };
  const free = { driver: 'e131', address: AT, leds: 10, universe: 9 };
  // The first tree has 400 LEDs there from universe 3 on, so up to 5.
  assert.deepEqual(await save(free, { ...free, universe: 5 }), [400, 'overlaps', 1, '1']);
  assert.deepEqual(await save({ ...free, driver: 'artnet', universe: 17 }), [400, 'overlaps', 0, '1']);
  assert.equal((await tree.get('setup', other)).strings.length, 0);
  assert.deepEqual(await save(free, { ...free, universe: 6 }), [200, undefined, undefined, undefined]);
  // It comes over, shorter than it was: then the rest of its universes is free.
  const moving = { ...free, universe: 3 }, next = { ...free, universe: 4 };
  assert.deepEqual(await save(moving, next), [400, 'elsewhere', 0, '1']);
  assert.equal((await save({ ...moving, move: true }, next))[0], 200);
  assert.deepEqual((await tree.get('setup')).strings.map(({ driver }) => driver), ['wled', 'ddp', 'artnet']);
  assert.equal((await tree.post('tree/remove', { id: other })).status, 200);
  // Back to where it was.
  const { revision, strings } = await tree.get('setup');
  const all4 = [...strings.slice(0, 2), { driver: 'e131', address: AT, leds: 400, universe: 3 }, strings[2]];
  assert.equal((await tree.post('setup', { revision, strings: all4 })).status, 200);
  // One that is taken off before it has played has nothing to switch off.
  await tree.playing();
});

test('strings that are taken off get their own mode back', { timeout: 60000 }, async () => {
  const { revision } = await tree.get('setup');
  assert.equal((await tree.post('setup', { revision, strings: [] })).status, 200);
  await eventually('WLED is itself again', () => !wled.live, 10000);
  // Each has its own player, and none waits for the others.
  await eventually('the others are dark', () => [plain, e131, artnet].every(lights => last(lights).rgb.every(v => v === 0)));
  assert.ok(e131.ends > 0);
});
