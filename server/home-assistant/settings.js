/* What somebody said about their MQTT broker, in mqtt.json. The password is in there as it is, for the broker wants
 * to hear it. So it leaves this file only on its way to the broker it was given for: whoever names another address
 * has to give it again.
 */
import { randomBytes } from 'node:crypto';
import { hide } from '../../shared/node/log.js';
import { isAddress } from '../entries.js';
import { Refused } from '../http.js';
import { openUntilKept } from '../until-kept.js';
import { LANGUAGES } from './names.js';

const USUAL_PORT = 1883;
const LONGEST = 200;                     // letters of a name or a password
const isText = value => typeof value === 'string' && value.length <= LONGEST;
const isPort = value => Number.isInteger(value) && value >= 1 && value <= 65535;
/** Whether a setting may be that. The address is only empty as long as nobody gave one. */
const CAN_BE = {
  on: value => typeof value === 'boolean',
  automatic: value => typeof value === 'boolean',
  address: value => value === '' || isAddress(value),
  port: isPort,
  tls: value => typeof value === 'boolean',
  name: isText,
  password: value => value === null || isText(value),
  language: value => LANGUAGES.includes(value),
};
/** With another one of these it is another connection, and who knows with whom. */
const PLACE = ['address', 'port', 'tls'];
/** `automatic`: Home Assistant itself says where its broker is (supervisor.js), and the rest is not used. */
const EMPTY = { on: false, automatic: false, address: '', port: USUAL_PORT, tls: false, name: '', language: 'en' };

/** `store` is the data folder of the home, `isApp`: we run as an app of Home Assistant, so it can be automatic. */
export function openBrokerSettings(store, { isApp = false } = {}) {
  const kept = store.read('mqtt');
  const fine = Object.keys(CAN_BE).filter(key => kept[key] !== undefined && CAN_BE[key](kept[key]));
  let now = {
    ...EMPTY,
    automatic: isApp,
    ...Object.fromEntries(fine.map(key => [key, kept[key]])),
    // Several homes may use one broker, so each has a name of its own there.
    home: /^[0-9a-f]{8}$/.test(kept.home) ? kept.home : randomBytes(4).toString('hex'),
    // The trees the broker was told of: one that is gone has to be taken back there.
    told: Array.isArray(kept.told) ? kept.told.map(String) : [],
  };

  const hideIts = ({ address, password }) => hide([address, password]);
  hideIts(now);
  function save(next) {
    hideIts(next);
    store.write('mqtt', next);
    now = next;
    notes.isKept();
  }
  const notes = openUntilKept(() => store.write('mqtt', now));
  return {
    now: () => now,
    /** Takes over what is given. Refused with the name of the setting that cannot be that, or with 'password again'. */
    change(given) {
      const changes = Object.fromEntries(Object.entries(given).filter(([key]) => Object.hasOwn(CAN_BE, key)));
      const wrong = Object.keys(changes).find(key => !CAN_BE[key](changes[key]));
      if (wrong) throw new Refused(400, wrong);
      const next = { ...now, ...changes }, isElsewhere = PLACE.some(key => next[key] !== now[key]);
      if (next.automatic && !isApp) throw new Refused(400, 'automatic');
      if (next.on && !next.automatic && !next.address) throw new Refused(400, 'address');
      if (now.password && isElsewhere && changes.password === undefined) throw new Refused(400, 'password again');
      // MQTT 3.1.1 has no password without a name (3.1.2.9).
      if (next.password && !next.name) throw new Refused(400, 'name');
      if (!next.password) delete next.password;
      save(next);
    },
    /** `trees`: the ids of those the broker knows of now. */
    noteTold(trees) {
      if (JSON.stringify(trees) === JSON.stringify(now.told)) return;
      now = { ...now, told: trees };
      notes.tryIt();
    },
    close: notes.close,
    /** Nothing is saved any more: the file is another one now. */
    leave: notes.isKept,
  };
}
