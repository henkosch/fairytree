/* A meter for each microphone device that speaks, whether the tree follows it or not: so one
 * sees that it works, and which one it is, by making a noise beside it.
 */
import { el } from '../../ui/dom.js';
import { whileSeen } from '../../ui/while-seen.js';
import { openDeviceRows } from './device-rows.js';
import { soundOf } from './device-sound.js';
import { openMeter } from './meter.js';

/** `nameOf(device)` is what it is called, `isFollowed(device)` whether the tree follows it, or would, and `sensitivity()`
 * how sensitive the ear is just now. Returns { element, close }. */
export function openDeviceMeters({ connection, t, nameOf, isFollowed, sensitivity }) {
  const list = openDeviceRows({ add: addRow, isFollowed });
  const none = openMeter(t); // while nobody speaks
  const box = el('div', { className: 'meters' });
  const marks = el('span', { hidden: true }, ` ${t('music.meter_marks')}`);
  const element = el('div', {}, box, el('p', { className: 'note' }, t('music.meter_note'), marks));

  function addRow(device) {
    const meter = openMeter(t);
    const row = el('div', { className: 'meter-row' }, el('b', {}, nameOf(device)), meter.element);
    return { element: row, meter, stop: meter.play() };
  }
  function arrange() {
    const rows = list.rows();
    for (const row of rows) row.element.classList.toggle('followed', isFollowed(row.device));
    marks.hidden = !list.haveMarks();
    const wanted = rows.length ? rows.map(row => row.element) : [none.element];
    if (wanted.length === box.children.length && wanted.every((one, i) => one === box.children[i])) return;
    box.replaceChildren(...wanted);
  }
  /** What the devices say; null: there is no connection for it. */
  function see(devices) {
    const now = performance.now();
    const isThere = devices !== null;
    if (!isThere) list.wait(now);
    for (const device of devices ?? []) list.see(device, now).meter.hear(soundOf(device, sensitivity()));
    for (const meter of [none, ...list.rows().map(row => row.meter)]) meter.connect(isThere);
    arrange();
  }
  function lookForGone() {
    for (const row of list.takeGone(performance.now())) row.stop();
    arrange();
  }
  const close = whileSeen(box, () => {
    for (const row of list.rows()) row.stop = row.meter.play();
    see(null);
    const ends = [none.play(), connection.watchSound(see)];
    const looking = setInterval(lookForGone, 1000);
    return () => {
      clearInterval(looking);
      for (const end of ends) end();
      for (const row of list.rows()) row.stop();
    };
  });
  arrange();
  return { element, close };
}
