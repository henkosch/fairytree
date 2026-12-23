/* What a microphone device says, for a meter. */
import { measureOfDevice } from '../../../music/strengths.js';

const measures = { ours: measureOfDevice({ isOurs: true }), wled: measureOfDevice({ isOurs: false }) };

/** `device` is one of those of connection.watchSound(). WLED has a scale of its own, on which a mark for what counts
 * would say little. */
export function soundOf({ ours, bands }, sensitivity) {
  if (!ours) return { strengths: measures.wled.strengths(bands), countsFrom: null };
  return { strengths: measures.ours.strengths(bands), countsFrom: measures.ours.countsFrom(sensitivity) };
}
/** The one of them that the tree follows, or would follow. */
export const followedOf = (devices, { device, from }) =>
  devices.find(({ id, address }) => (device === null ? address === from : id === device));
