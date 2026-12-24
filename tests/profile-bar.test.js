/* Saving a profile, and the row with the switch, pressed like on the page. */
import assert from 'node:assert/strict';
import test from 'node:test';
import { button, element, fakePage } from './help/fake-page.js';

fakePage();
const { find, setOwn } = await import('../effects/engine/catalogue/catalogue.js');
const i18n = await import('../frontend/ui/i18n.js');
const { profileBar } = await import('../frontend/panels/tune/profile-bar.js');
const { createLights } = await import('../frontend/shell/lights.js');
for (const file of ['ui', 'effects', 'profiles', 'lights', 'groups']) await i18n.need(file);
const { t } = i18n;

test('what is saved is the last step of tuning, not the first', async () => {
  setOwn({ profiles: [{ id: 'p-1', name: 'Mine', effect: 'velvet', params: { turns: 3 }, flashes: false }] });
  for (const id of ['velvet', 'p-1']) {
    const { effect, params: base } = find(id);
    const saved = [];
    let show = { id, effect, base, params: { gold: [255, 106, 18] } };
    const bar = profileBar({
      t,
      page: { show: { now: () => show, become() {} } },
      connection: {
        saveProfile: async p => {
          saved.push(p);
          return 'p-2';
        },
      },
    });
    show = { ...show, params: { gold: [0, 255, 0] } }; // dragged on, while the bar stands
    if (id === 'p-1') await button(bar, t('profiles.save')).onclick();
    button(bar, t('profiles.save_as')).onclick();
    show = { ...show, params: { gold: [0, 0, 255] } }; // and on, while the name is asked for
    await bar.querySelector('form').onsubmit({ preventDefault() {} });
    assert.deepEqual(
      saved.map(p => p.params.gold),
      id === 'p-1'
        ? [
            [0, 255, 0],
            [0, 0, 255],
          ]
        : [[0, 0, 255]],
    );
    assert.equal(saved.at(-1).params.turns, id === 'p-1' ? 3 : effect.defaults.turns);
  }
  setOwn({});
});

test('the row says that the time is not known yet, and days in every language', async () => {
  const box = element('div');
  const row = createLights(box, { t, act: {} });
  const slots = [
    { id: 'a', play: null },
    { id: 'b', play: { show: 'snow' } },
  ];
  const show = timetable => {
    row.show({
      show: { id: null },
      brightness: 40,
      groups: [],
      timetable: { on: true, slots, now: null, by_hand: false, next: null, ...timetable },
    });
    return box.textContent;
  };
  assert.match(show({ no_time: true }), /does not know the time yet/);
  const saturday = { now: 'a', by_hand: true, next: { id: 'b', start: '18:00', day: 6, in_s: 2e5 } };
  assert.match(show(saturday), /on again on Saturday at 18:00\./);
  await i18n.use('hu');
  row.write();
  assert.match(show(saturday), /szombaton 18:00-kor/);
  await i18n.use('en');
});

test('who switches the lights off by hand learns when they come back', () => {
  const box = element('div');
  const row = createLights(box, { t, act: {} });
  const slots = [
    { id: 'a', play: { group: 'g-calm' } },
    { id: 'b', play: { group: 'g-night' } },
    { id: 'c', play: null },
  ];
  const says = (id, next) => {
    row.show({
      show: { id },
      brightness: 40,
      groups: [{ id: 'g-calm', name: '', shows: [] }],
      timetable: { on: true, slots, now: 'a', by_hand: true, next: { id: next, start: '22:00', day: 3, in_s: 900 } },
    });
    return box.textContent;
  };
  assert.match(says(null, 'b'), /on again at 22:00/);
  assert.doesNotMatch(says(null, 'c'), /on again/);
  assert.match(says('snow', 'b'), /Chosen by hand, until 22:00/);
});

test('what is there for a moment is said with its end, and there is a way back now', () => {
  const box = element('div');
  const asked = [];
  const row = createLights(box, { t, act: { endMoment: () => asked.push('back') } });
  const timetable = { on: true, slots: [], no_time: true };
  const show = moment => {
    row.show({ show: { id: 'disco' }, brightness: 100, groups: [], timetable, moment });
    return box.textContent;
  };
  const at = new Date(Date.now() + 600e3);
  const time = [at.getHours(), at.getMinutes()].map(n => String(n).padStart(2, '0')).join(':');
  assert.ok(show({ left_s: 600, covers: true }).includes(`For a moment, until ${time}`));
  [...box.querySelectorAll('button')].find(one => one.textContent === 'Back now').onclick();
  assert.deepEqual(asked, ['back']);
  assert.match(show(null), /does not know the time yet/, 'then the timetable has the line again');
});
