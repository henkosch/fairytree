/* The timetable's page while somebody else changes the same entry on another phone. */
import assert from 'node:assert/strict';
import test, { beforeEach } from 'node:test';
import { button, fakePage } from './help/fake-page.js';

fakePage();
const { need, t } = await import('../frontend/ui/i18n.js');
const { open } = await import('../frontend/panels/timetable/timetable.js');
await need('timetable');

const ENTRY = { id: 'a', days: [1, 2, 3, 4, 5, 6, 7], start: '18:00', play: { show: 'candles' }, every_min: 3, brightness: 100 };
const OTHER = { ...ENTRY, id: 'b', start: '22:00', play: null };
let slots;
beforeEach(() => {
  slots = [ENTRY, OTHER];
});
/** The page of the timetable, and what it sends. `refuse`: how the server answers next, { now }. */
function made() {
  const box = globalThis.document.createElement('div');
  const page = { box, sent: [], refuse: null, isLeft: false };
  const connection = {
    async timetable(changes) {
      page.sent.push(structuredClone(changes));
      const { refuse } = page;
      page.refuse = null;
      if (refuse) throw Object.assign(new Error('409'), { refused: true, status: 409, answer: refuse });
    },
  };
  const going = { inside() {}, up: () => (page.isLeft = true) };
  const state = () => ({ timetable: { on: true, slots, now: null }, groups: [] });
  page.close = open(box, { connection, page: { state, going, listen: () => () => {} }, t });
  page.says = () => box.textContent;
  page.press = name => button(box, t(name)).onclick();
  page.openEntry = start => box.all().find(one => one.tag === 'button' && one.textContent.startsWith(start)).onclick();
  page.type = value => {
    const [time] = box.querySelectorAll('input');
    time.value = value;
    time.oninput();
  };
  page.save = () => box.querySelector('form').onsubmit({ preventDefault() {} });
  return page;
}
const settled = () => new Promise(done => setImmediate(done));

test('the server hears how the entry was when it was opened, and of a new one nothing', async () => {
  const page = made();
  page.openEntry('18:00');
  page.type('19:00');
  page.save();
  await settled();
  assert.deepEqual(page.sent, [{ slot: { ...ENTRY, start: '19:00' }, was: ENTRY }]);
  assert.ok(page.isLeft);
  const other = made();
  other.press('timetable.add');
  other.save();
  assert.ok(!('was' in other.sent[0]) && !other.sent[0].slot.id);
  other.close();
});

test('somebody else was faster: it is said, what was typed stays, and is saved as a new entry', async () => {
  for (const now of [null, { ...ENTRY, start: '17:30' }]) {
    const page = made();
    page.openEntry('18:00');
    page.type('19:00');
    page.refuse = { now };
    page.save();
    await settled();
    assert.ok(!page.isLeft);
    assert.ok(page.says().includes(now ? '17:30' : t('timetable.gone')), page.says());
    assert.equal(page.box.querySelector('input').value, '19:00');
    assert.ok(!button(page.box, t('timetable.remove')));
    page.save();
    await settled();
    const { slot, was } = page.sent[1];
    assert.deepEqual([slot.id, slot.start, was, page.isLeft], [undefined, '19:00', undefined, true]);
  }
});

test('or they give it up, and nothing of it is left', async () => {
  const page = made();
  page.openEntry('18:00');
  page.type('19:00');
  page.refuse = { now: null };
  page.save();
  await settled();
  page.press('timetable.give_up');
  assert.ok(page.isLeft);
  page.close();
  assert.ok(!made().says().includes(t('timetable.unfinished')));
});

test('whoever wants to delete what was changed meanwhile sees first how it is now', async () => {
  const page = made();
  page.openEntry('18:00');
  page.refuse = { now: { ...ENTRY, start: '17:30' } };
  const remove = () => {
    const control = button(page.box, t('timetable.remove'));
    Object.assign(control, { classList: { contains: () => true } });
    control.onclick();
  };
  remove();
  await settled();
  assert.deepEqual(page.sent[0], { remove: 'a', was: ENTRY });
  assert.equal(page.box.querySelector('input').value, '17:30');
  assert.ok(page.says().includes(t('timetable.look_again', { now: '' }).slice(0, 40)));
  remove();
  await settled();
  assert.equal(page.sent[1].was.start, '17:30');
  assert.ok(page.isLeft);
});
