/* Which microphone devices have a meter in the panel, and since when they are silent. No
 * screen here: device-meters.js draws them.
 */
const GONE_MS = 10000; // so long without a word, and a device goes, unless the tree follows it

/** `add(device)` makes what belongs to a device, and `isFollowed(device)` says whether the tree follows it, or would.
 * `rows()` are { device, at, ... } with what add() returned, in the order in which they came. */
export function openDeviceRows({ add, isFollowed }) {
  const rows = new Map(); // by their id
  return {
    rows: () => [...rows.values()],
    /** Whether any of them has marks (effects/engine/hearing/strengths.js): WLED has none. */
    haveMarks: () => [...rows.values()].some(({ device }) => device.ours),
    /** It speaks. It may have another address than before. */
    see(device, now) {
      if (!rows.has(device.id)) rows.set(device.id, add(device));
      return Object.assign(rows.get(device.id), { device, at: now });
    },
    /** Nothing can be heard of any of them for now, and that is not their fault. */
    wait(now) {
      for (const row of rows.values()) row.at = now;
    },
    /** Takes away those that are gone, and returns them. */
    takeGone(now) {
      const gone = [...rows.values()].filter(({ device, at }) => now - at > GONE_MS && !isFollowed(device));
      for (const { device } of gone) rows.delete(device.id);
      return gone;
    },
  };
}
