/* What a microphone device says, for a meter. */
import { measureOfDevice } from '../../../effects/engine/hearing/strengths.js';

const measures = { ours: measureOfDevice({ isOurs: true }), wled: measureOfDevice({ isOurs: false }) };

/** `device` is one of those of connection.watchSound(). */
export const soundOf = ({ ours, bands }, sensitivity) => (ours ? measures.ours : measures.wled).soundOf(bands, sensitivity);
/** The one of them that the tree follows, or would follow. */
export const followedOf = (devices, { device, from }) =>
  devices.find(({ id, address }) => (device === null ? address === from : id === device));
