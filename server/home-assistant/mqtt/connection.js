/* One connection to an MQTT broker, from the first word to the end. client.js makes a new one when it is over. */
import net from 'node:net';
import tls from 'node:tls';
import {
  GOODBYE, KIND, NotMqtt, PING, connectPacket, openReader, publishPacket, readPublished, subscribePacket,
} from './packets.js';

/** Why there is no connection. The page has a text for each (shared/locales/en/homeassistant.js). */
export const WHY = {
  NO_SUCH_NAME: 'no_such_name',          // nobody knows that name
  NOBODY: 'nobody',                      // nobody answers at that address
  NO_BROKER: 'no_broker',                // a computer answers, but nothing is at that port
  STRANGE: 'strange',                    // something is there that is no broker, or wants an encrypted connection
  PASSWORD: 'password',                  // the broker does not let us in with this name and password
  BUSY: 'busy',                          // the broker is not ready
  REFUSED: 'refused',                    // it does not want us for a reason of its own
  CERTIFICATE: 'certificate',            // nobody we trust says that it is the broker
  NO_ENCRYPTION: 'no_encryption',        // no encrypted connection comes about
  LOST: 'lost',                          // there was a connection
};
/** The broker's answer to our first packet (3.2.2.3). Many say 5 to a wrong password, and not 4. */
const ANSWERS = { 3: WHY.BUSY, 4: WHY.PASSWORD, 5: WHY.PASSWORD };
const NOT_FOUND = ['ENOTFOUND', 'EAI_AGAIN', 'EAI_FAIL', 'ENODATA'];
const REFUSED_FILTER = 0x80;             // 3.9.3
const SUBSCRIPTION = 1;                  // the number of our only one
const LONGEST_GOODBYE_MS = 500;

function whyNotReached({ code = '' }) {
  if (NOT_FOUND.includes(code)) return WHY.NO_SUCH_NAME;
  return code === 'ECONNREFUSED' ? WHY.NO_BROKER : WHY.NOBODY;
}
const isAboutCertificate = ({ code = '' }) => /CERT|SELF_SIGNED|UNABLE_TO_/.test(code);

/**
 * to          { address, port, tls, name, password }; `authorities`: certificates that are trusted besides the usual
 * about       { id, will, filters }: who we are, what is said if we are gone (packets.js), and what we want to hear;
 *             the first of the filters is the one that matters
 * pace        { answer_s, keepAlive_s }: how long the broker may take for an answer, and the longest silence
 * onReady({ mayHear })   the broker let us in; `mayHear`: it also lets us hear that
 * onMessage({ topic, text, isRetained })
 * onEnd(why)  it is over, or never came about. Called once, and not after close()
 *
 * It throws if the authorities are no certificates. Whatever comes later is told with onEnd.
 */
export function openConnection(to, about, { pace, onReady, onMessage, onEnd }) {
  let isReached = false, isLetIn = false, isOver = false;
  let isWaiting = false;                 // for the answer to a ping
  let pinging = null;

  const where = { host: to.address, port: to.port };
  // A broker that several people share has to hear its name (RFC 6066, 3). An address must not be sent as one.
  const servername = net.isIP(to.address) ? '' : to.address;
  const socket = to.tls ? tls.connect({ ...where, servername, ca: to.authorities }) : net.connect(where);
  const patience = setTimeout(() => end(isReached ? WHY.STRANGE : WHY.NOBODY), 1000 * pace.answer_s);

  function stop() {
    isOver = true;
    clearTimeout(patience);
    clearInterval(pinging);
  }
  function end(why) {
    if (isOver) return;
    stop();
    socket.destroy();
    onEnd(why);
  }
  function whyFailed(error) {
    if (isLetIn) return WHY.LOST;
    if (!isReached) return whyNotReached(error);
    if (!to.tls) return WHY.STRANGE;
    return isAboutCertificate(error) ? WHY.CERTIFICATE : WHY.NO_ENCRYPTION;
  }

  function hear({ kind, flags, body }) {
    if (!isLetIn && kind !== KIND.CONNACK) throw new NotMqtt('a broker says first whether it lets us in');
    if (kind === KIND.CONNACK) beLetIn(body);
    else if (kind === KIND.PUBLISH) onMessage(readPublished({ flags, body }));
    else if (kind === KIND.SUBACK) beReady(body);
    else if (kind === KIND.PINGRESP) isWaiting = false;
    else throw new NotMqtt('a packet that was not asked for');
  }
  function beLetIn(body) {
    if (isLetIn || body.length !== 2) throw new NotMqtt('that is no answer');
    const [, answer] = body;
    if (answer !== 0) {
      end(ANSWERS[answer] ?? WHY.REFUSED);
      return;
    }
    isLetIn = true;
    // Twice as often as it was promised, so the broker never has to wonder (3.1.2.10).
    pinging = setInterval(ping, (1000 * pace.keepAlive_s) / 2);
    socket.write(subscribePacket(SUBSCRIPTION, about.filters));
  }
  function beReady(body) {
    clearTimeout(patience);
    onReady({ mayHear: body[2] !== REFUSED_FILTER });
  }
  function ping() {
    if (isWaiting) {
      end(WHY.LOST);
      return;
    }
    isWaiting = true;
    socket.write(PING);
  }

  const read = openReader(packet => {
    if (!isOver) hear(packet);
  });
  socket.setNoDelay(true);
  socket.on('connect', () => {
    isReached = true;
  });
  socket.on(to.tls ? 'secureConnect' : 'connect', () => {
    socket.write(connectPacket({ ...about, name: to.name, password: to.password, keepAlive_s: pace.keepAlive_s }));
  });
  socket.on('data', piece => {
    try {
      read(piece);
    } catch (e) {
      end(isLetIn ? WHY.LOST : WHY.STRANGE);
    }
  });
  socket.on('error', error => end(whyFailed(error)));
  socket.on('close', () => end(whyFailed({})));

  return {
    /** False if it cannot be sent now, because the connection is over, or still busy with what was said before. */
    publish(topic, text, { retain = false } = {}) {
      if (isOver || !isLetIn || socket.writableNeedDrain) return false;
      socket.write(publishPacket(topic, text, { retain }));
      return true;
    },
    /** Says goodbye, so the broker keeps our will to itself. Resolves when that is said, or nobody listens. */
    close() {
      if (isOver) return Promise.resolve();
      stop();
      return new Promise(resolve => {
        const enough = setTimeout(() => socket.destroy(), LONGEST_GOODBYE_MS);
        socket.on('close', () => {
          clearTimeout(enough);
          resolve();
        });
        if (isLetIn) socket.end(GOODBYE);
        else socket.destroy();
      });
    },
  };
}
