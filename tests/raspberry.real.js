/* LEDs wired to a Raspberry Pi: the real helper in Python, with a pretended
 * module for the pins (help/fake-pi). What comes out is read as the LEDs would
 * read it, by their data sheets. Nobody has tried it on a real one. */
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { after } from 'node:test';
import { contract } from './help/driver-contract.js';
import { eventually } from './help/wait.js';
import raspberry from '../player/drivers/raspberry.js';

const isPython = name => {
  try {
    execFileSync(name, ['-c', 'import sys; assert sys.version_info >= (3, 6)'], { stdio: 'ignore', windowsHide: true });
    return true;
  } catch {
    return false;
  }
};
const python = ['python3', 'python'].find(isPython);
const skip = !python && 'there is no Python on this computer';

const FOLDER = fs.mkdtempSync(path.join(os.tmpdir(), 'tree-pi-'));
after(() => fs.rmSync(FOLDER, { recursive: true, force: true, maxRetries: 10 }));
const MODEL = path.join(FOLDER, 'model');
const WIRE = path.join(FOLDER, 'wire');
fs.writeFileSync(MODEL, 'Raspberry Pi 4 Model B Rev 1.4\0');
Object.assign(process.env, {
  PI_PYTHON: python,
  PI_MODEL: MODEL,
  FAKE_PI_WIRE: WIRE,
  PYTHONPATH: path.join(import.meta.dirname, 'help', 'fake-pi'),
  PYTHONDONTWRITEBYTECODE: '1',
});

/** What was sent since the last look: [{ speed, bytes }]. */
function sent() {
  if (!fs.existsSync(WIRE)) return [];
  const lines = fs.readFileSync(WIRE, 'latin1').split(/\r?\n/).slice(0, -1);
  return lines.map(line => line.split(' ')).map(([speed, hex]) => ({ speed: Number(speed), bytes: Buffer.from(hex, 'hex') }));
}

/** A WS2812 measures how long the wire is high: 0.25 to 0.55 microseconds is 0, 0.65 to 0.95 is 1, and a pause of
 * 280 is the end of the picture. */
function readByWs2812({ speed, bytes }) {
  const wire = [...bytes].map(byte => byte.toString(2).padStart(8, '0')).join('');
  const microseconds = text => (text.length / speed) * 1e6;
  const [, before, light, end] = /^(0*)(1[01]*?)(0*)$/.exec(wire);
  assert.ok(microseconds(before) >= 280, 'a pause before');
  assert.ok(microseconds(end) >= 280, 'a pause after');
  const bits = [...(light + '0'.repeat(4)).matchAll(/(1+)(0+)/g)].map(([, high, low], i, all) => {
    const length = microseconds(high);
    const isLast = i === all.length - 1;
    if (!isLast) assert.ok(Math.abs(microseconds(high + low) - 1.25) < 0.6, 'the length of a bit');
    if (length > 0.25 && length < 0.55) return 0;
    assert.ok(length > 0.65 && length < 0.95, `${length} microseconds`);
    return 1;
  });
  assert.equal(bits.length % 8, 0);
  return Array.from({ length: bits.length / 8 }, (_, i) => parseInt(bits.slice(8 * i, 8 * i + 8).join(''), 2));
}
/** An APA102 waits for 32 zeroes, then every LED takes 111, its brightness, blue, green, red. */
function readByApa102({ bytes }, leds) {
  assert.ok(bytes.subarray(0, 4).every(v => v === 0));
  const colours = [];
  for (let i = 0; i < leds; i++) {
    const [head, ...bgr] = bytes.subarray(4 + 4 * i, 8 + 4 * i);
    assert.equal(head, 0xff, 'full brightness');
    colours.push(...bgr);
  }
  const end = bytes.subarray(4 + 4 * leds);
  assert.ok(end.every(v => v === 0) && end.length * 8 >= 32 + leds / 2, 'long enough for the last LED');
  return colours;
}

if (!skip) contract(raspberry, { leds: 100 });

const PICTURE = Uint8Array.from({ length: 300 }, (_, i) => (i * 37) % 256);
const swapped = (rgb, order) => [...rgb.map((_, i) => rgb[i - (i % 3) + 'RGB'.indexOf(order[i % 3])])];
/** Plays one picture and ends: { first, last } transfers. */
async function play(config) {
  fs.rmSync(WIRE, { force: true });
  const string = await raspberry.open(config);
  await string.start();
  string.paint(PICTURE);
  await eventually('it is out', () => sent().length === 1, 20000);
  string.paint(PICTURE);
  await eventually('the next one', () => sent().length === 2, 5000);
  await string.stop();
  string.close();
  assert.equal(sent().length, 3);
  return { first: sent()[0], last: sent()[2] };
}

test('WS2812: pulses as long as its data sheet wants them, green first', { skip }, async () => {
  const { first, last } = await play({ leds: 100 });
  assert.deepEqual(readByWs2812(first), swapped(PICTURE, 'GRB'));
  assert.ok(readByWs2812(last).every(v => v === 0), 'dark at the end');
  assert.deepEqual(readByWs2812((await play({ leds: 100, order: 'RGB' })).first), [...PICTURE]);
});

test('APA102: a clocked one, blue first', { skip }, async () => {
  const { first, last } = await play({ leds: 100, chip: 'APA102' });
  assert.deepEqual(readByApa102(first, 100), swapped(PICTURE, 'BGR'));
  assert.ok(readByApa102(last, 100).every(v => v === 0));
});

// Windows may end the helper together with the program, before it can do anything. No Raspberry Pi runs Windows.
const skipKilled = skip || (process.platform === 'win32' && 'on Windows the helper may end with the program');
test('a helper whose program was killed switches the LEDs off', { skip: skipKilled }, async () => {
  fs.rmSync(WIRE, { force: true });
  const driver = JSON.stringify(new URL('../player/drivers/raspberry.js', import.meta.url).href);
  const program = `const { default: driver } = await import(${driver});
    const string = await driver.open({ leds: 10 });
    await string.start();
    setInterval(() => string.paint(new Uint8Array(30).fill(99)), 50);`;
  const player = spawn(process.execPath, ['--input-type=module', '-e', program], { stdio: 'ignore' });
  await eventually('it plays', () => sent().length > 3, 20000);
  assert.ok(readByWs2812(sent().at(-1)).every(v => v === 99));
  player.kill('SIGKILL');
  await eventually('dark', () => readByWs2812(sent().at(-1)).every(v => v === 0), 5000);
});

test('more LEDs than the system can send at once are refused, and the log says why', { skip }, async () => {
  const helper = path.join(import.meta.dirname, '..', 'player', 'drivers', 'lib', 'pi_leds.py');
  const run = (...args) => execFileSync(python, [helper, ...args], { input: '', stdio: 'pipe', windowsHide: true });
  assert.throws(() => run('500', 'WS2812'), /spidev\.bufsiz=4096/);
  run('500', 'APA102'); // these do not mind a pause
});

test('it is only offered where it can work, or else says what is missing', { skip }, async t => {
  t.after(() => {
    process.env.PI_PYTHON = python;
    process.env.PI_MODEL = MODEL;
    delete process.env.FAKE_PI_TROUBLE;
  });
  assert.equal(await raspberry.available(), true);
  for (const [trouble, said] of [
    ['no spi', /raspi-config/],
    ['no rights', /usermod -aG spi/],
  ]) {
    process.env.FAKE_PI_TROUBLE = trouble;
    const missing = await raspberry.available();
    assert.match(missing.en, said);
    assert.match(missing.hu, said);
    const string = await raspberry.open({ leds: 10 });
    assert.deepEqual(await string.health(), { ok: false, detail: 'not possible here' });
  }
  delete process.env.FAKE_PI_TROUBLE;
  const folder = process.env.PYTHONPATH;
  process.env.PYTHONPATH = '';
  assert.match((await raspberry.available()).en, /python3-spidev/);
  process.env.PYTHONPATH = folder;
  process.env.PI_PYTHON = 'no-such-python';
  assert.match((await raspberry.available()).en, /apt install python3 /);
  process.env.PI_MODEL = path.join(FOLDER, 'nowhere');
  assert.equal(await raspberry.available(), false);
  fs.writeFileSync(path.join(FOLDER, 'other'), 'Some other board');
  process.env.PI_MODEL = path.join(FOLDER, 'other');
  assert.equal(await raspberry.available(), false);
});
