/* A meter for each microphone device that speaks, whether the tree follows it or not: so one
 * sees that it works, and which one it is, by making a noise beside it.
 */
import { el } from '../../ui/dom.js';
import { whileSeen } from '../../ui/while-seen.js';
import { soundOf } from './device-sound.js';
import { openMeter } from './meter.js';

const GONE_MS = 10000; // so long without a word, and its meter goes, unless the tree follows it

/** `nameOf(device)` is what it is called, `isFollowed(device)` whether the tree follows it, or would, and `sensitivity()`
 * how sensitive the ear is just now. Returns { element, close }. */
export function openDeviceMeters({ connection, t, nameOf, isFollowed, sensitivity }) {
  const rows = new Map(); // id -> { element, meter, stop, at }
  const element = el('div', { className: 'meters' });
  const none = openMeter(t); // while nobody speaks

  function addRow(device) {
    const meter = openMeter(t);
    const name = el('b', {}, nameOf(device));
    const row = { element: el('div', { className: 'meter-row' }, name, meter.element), device, meter, stop: meter.play(), at: 0 };
    rows.set(device.id, row);
    return row;
  }
  function removeRow(id) {
    rows.get(id).stop();
    rows.delete(id);
  }
  function arrange() {
    for (const row of rows.values()) row.element.classList.toggle('followed', isFollowed(row.device));
    const wanted = rows.size ? [...rows.values()].map(row => row.element) : [none.element];
    if (wanted.length === element.children.length && wanted.every((one, i) => one === element.children[i])) return;
    element.replaceChildren(...wanted);
  }
  function see(devices) {
    const now = performance.now();
    for (const device of devices) {
      const row = rows.get(device.id) ?? addRow(device);
      row.at = now;
      row.meter.hear(soundOf(device, sensitivity()));
    }
    arrange();
  }
  function lookForGone() {
    const now = performance.now();
    for (const [id, { at, device }] of [...rows]) if (now - at > GONE_MS && !isFollowed(device)) removeRow(id);
    arrange();
  }
  const unwatch = whileSeen(element, () => {
    for (const row of rows.values()) row.stop = row.meter.play();
    const stopNone = none.play();
    const end = connection.watchSound(see);
    const looking = setInterval(lookForGone, 1000);
    return () => {
      end();
      clearInterval(looking);
      stopNone();
      for (const row of rows.values()) row.stop();
    };
  });
  arrange();
  return { element, close: unwatch };
}
