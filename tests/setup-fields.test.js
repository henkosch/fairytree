/* Lights described by hand in the setup: what a driver asks for, in the page's
 * language, and what the server is told of the answers. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { button, element, fakePage } from './help/fake-page.js';
import { settled } from './help/wait.js';
import { findDrivers } from '../player/drivers/index.js';
import { driverInfo, whichAreAvailable } from '../player/supervisor/driver-info.js';
import { driversForPage } from '../server/trees/string-entries.js';
import { LANGUAGES } from '../frontend/ui/i18n.js';

fakePage();
const i18n = await import('../frontend/ui/i18n.js');
const { byHand } = await import('../frontend/panels/setup/by-hand.js');
await i18n.need('setup');
const all = await findDrivers();
const drivers = driversForPage(driverInfo(all), await whichAreAvailable(all));

/** The form for one kind of lights: what is typed is by the key of the setting. */
function openForm(id, { missing, answer } = {}) {
  const added = [];
  const asked = [];
  const form = byHand({
    drivers: drivers.map(one => (one.id === id && missing ? { ...one, missing } : one)),
    add: (lights, how) => added.push([lights, how]),
    isKnown: () => false,
    ask: async lights => {
      asked.push(lights);
      return answer;
    },
  });
  element('div').append(form);
  const inputOf = key => form.querySelector(`[data-key="${key}"]`);
  inputOf('kind').value = id;
  inputOf('kind').onchange();
  return {
    form,
    added,
    asked,
    type(values) {
      for (const [key, value] of Object.entries(values)) inputOf(`hand-${key}`).value = String(value);
    },
    async submit() {
      await form.onsubmit({ preventDefault() {} });
      await settled();
    },
  };
}

test('those that a home has come first, and lights that cannot be wired to this computer not at all', () => {
  const ids = drivers.map(({ id }) => id);
  assert.ok(ids.indexOf('wled') < ids.indexOf('artnet') && ids.indexOf('govee') < ids.indexOf('ddp'));
  assert.ok(!ids.includes('raspberry'), 'unless this is a Raspberry Pi');
});

test('only what was answered is sent, numbers as numbers', async () => {
  const e131 = openForm('e131');
  e131.type({ leds: 300, universe: 5, size: 512, order: 'GRB' });
  await e131.submit();
  assert.deepEqual(e131.added, [[{ driver: 'e131', leds: 300, universe: 5, size: 512, order: 'GRB' }, undefined]]);
  assert.deepEqual(e131.asked, [], 'they never answer, so nobody waits for them');
});

test('what the lights say fills the gaps, and what their owner says counts more', async () => {
  const answer = { driver: 'artnet', id: 'x', name: 'Node', address: '192.0.2.5', leds: null, universe: 16 };
  const first = openForm('artnet', { answer });
  first.type({ address: '192.0.2.5', leds: 50 });
  await first.submit();
  assert.deepEqual(first.added[0][0], { ...answer, leds: 50 });
  const second = openForm('artnet', { answer });
  second.type({ address: '192.0.2.5', universe: 0 });
  await second.submit();
  assert.equal(second.added[0][0].universe, 0);
});

test('without an address where one is needed nothing is added', async () => {
  const wled = openForm('wled');
  await wled.submit();
  assert.deepEqual(wled.added, []);
  assert.equal(document.activeElement?.dataset.key, 'hand-address');
});

test('where something is missing on this computer, that is said instead of the questions', () => {
  const { form } = openForm('ddp', { missing: { en: 'SPI is off.', hu: 'Az SPI ki van kapcsolva.' } });
  assert.match(form.textContent, /SPI is off\./);
  assert.equal(button(form, 'Add').closest('div').hidden, true);
  assert.equal(form.querySelector('[data-key="hand-leds"]'), null);
});

test('a driver speaks the language of the page', async t => {
  document.documentElement.lang = 'hu';
  t.after(() => {
    document.documentElement.lang = 'en';
  });
  const { form } = openForm('e131');
  assert.match(form.textContent, /Első univerzum/);
  assert.match(form.textContent, /A színek sorrendje/);
  assert.match(form.textContent, /Nyisd meg a vezérlő saját weboldalát/);
});

test('every driver that comes with the program says everything in both languages', async () => {
  const both = text => typeof text === 'string' || (!!text.en && !!text.hu);
  for (const { id, name, settings, help } of await findDrivers()) {
    assert.ok(both(name), id);
    for (const { key, label, note } of settings) {
      const isOurs = ['address', 'leds', 'id'].includes(key);
      assert.ok(isOurs || typeof label === 'object', `${id} ${key}`);
      assert.ok(both(label) && (!note || both(note)), `${id} ${key}`);
    }
    if (help) assert.equal(help.en.length, help.hu.length, id);
  }
});

test('in more languages a driver says as many steps; whoever writes one need not speak them all', async t => {
  const others = Object.keys(LANGUAGES).filter(language => !['en', 'hu'].includes(language));
  for (const { id, name, settings, help } of await findDrivers()) {
    const texts = [name, help, ...settings.flatMap(({ label, note }) => [label, note])].filter(Boolean);
    for (const language of others) {
      const isMissing = texts.some(text => typeof text === 'object' && !text[language]);
      if (isMissing) t.diagnostic(`${language}, to translate: some of player/drivers/${id}.js`);
      if (help?.[language]) assert.equal(help[language].length, help.en.length, `${id} ${language}`);
    }
  }
});
