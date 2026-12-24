/* What microphone devices say, for the meters. */
import { strengthsOfDevice } from '../../../effects/engine/hearing/strengths.js';
import { openValues } from '../../../effects/engine/hearing/values.js';

/** Returns soundOf(device, sensitivity), `device` being one of those of connection.watchSound(): { strengths, isHeard },
 * how high the bars are and whether the lights would follow that. Only an ear can say so, for each has to learn its
 * room (effects/engine/hearing/scale.js); so every device has one here, like that of the tree. */
export function openDeviceSounds({ clock = () => performance.now() / 1000 } = {}) {
  const ears = new Map(); // by the id of the device
  return ({ id, ours: isOurs, bands }, sensitivity) => {
    if (!ears.has(id)) ears.set(id, openValues({ isOurs }));
    const ear = ears.get(id);
    ear.setSensitivity(sensitivity);
    ear.hear(bands, clock());
    return { strengths: strengthsOfDevice({ isOurs, bytes: bands }), isHeard: ear.isHeard };
  };
}
/** The one of them that the tree follows, or would follow. */
export const followedOf = (devices, { device, from }) =>
  devices.find(({ id, address }) => (device === null ? address === from : id === device));
