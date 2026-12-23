/* A port at which other programs and devices in the home may send something without
 * being asked: pictures (ddp.js), or what a microphone hears (sound-port.js). Such
 * protocols have no password and no way to say who sends. So only computers at home are
 * heard, only what makes sense counts, nothing is ever answered, and whoever sends far too
 * much is not heard for a while.
 */
import dgram from 'node:dgram';
import net from 'node:net';
import os from 'node:os';
import { log } from '../common/log.js';

/** Addresses that only exist at home. A packet from the internet, should one get here, has another one. */
const HOME = new net.BlockList();
const HOME_NETWORKS = [['127.0.0.0', 8], ['10.0.0.0', 8], ['172.16.0.0', 12], ['192.168.0.0', 16], ['169.254.0.0', 16]];
for (const [address, bits] of HOME_NETWORKS) HOME.addSubnet(address, bits);
export const isFromHome = address => HOME.check(address);

const REST_MS = 5000;                    // so long nobody listens after far too much, or after something went wrong
const JOIN_MS = 60000;                   // so often it is seen whether there is another network now

/** The addresses of this computer in its networks. */
const ownAddresses = () => Object.values(os.networkInterfaces()).flat()
  .filter(({ family, internal }) => family === 'IPv4' && !internal).map(({ address }) => address);

/** Listens at a port until it is closed.
 *
 * read(bytes)      what a packet says, null if it makes no sense
 * hear(what, { address, port })    gets that
 * trouble(what)    is told 'port taken', 'flood', 'failed', or null when all is well
 * most             packets in a second; more are a flood
 * name             of what comes, for the log
 * group            a multicast address that is heard as well, in all networks of this computer
 * address          of this computer, if it is to be heard only there: for tests
 */
export function listenAtPort(port, { read, hear, trouble, most, name, group = null, address, create }) {
  const open = create ?? (() => dgram.createSocket('udp4'));
  let socket = null, isClosed = false, again = null, joining = null;
  let count = 0;                         // packets in this second
  let joined = new Set();                // the networks in which the group is heard

  function join() {
    for (const own of ownAddresses()) {
      if (joined.has(own)) continue;
      try {
        socket?.addMembership(group, own);
        joined.add(own);
      } catch (e) { /* not in this network, but perhaps in the others */ }
    }
  }
  function listen() {
    socket = open();
    joined = new Set();
    socket.on('error', e => {
      if (isClosed) return;
      log(`${name} cannot be received:`, e.message);
      trouble(e.code === 'EADDRINUSE' ? 'port taken' : 'failed');
      rest();
    });
    socket.on('message', (bytes, from) => {
      count++;
      if (count > most) return flood();
      const packet = isFromHome(from.address) && read(bytes);
      if (packet) hear(packet, from);
      return undefined;
    });
    socket.bind({ port, address }, () => {
      trouble(null);
      if (!group || address) return;
      join();
      joining = setInterval(join, JOIN_MS);
    });
  }
  /** Closed, so nobody has to look at what comes. Then once more. */
  function rest() {
    socket?.close();
    socket = null;
    clearInterval(joining);
    clearTimeout(again);
    again = setTimeout(listen, REST_MS);
  }
  function flood() {
    if (!socket) return;
    log(`far too much comes: ${name} are not received for a moment`);
    trouble('flood');
    rest();
  }
  const second = setInterval(() => {
    count = 0;
  }, 1000);
  listen();
  return {
    close() {
      isClosed = true;
      clearInterval(second);
      clearInterval(joining);
      clearTimeout(again);
      socket?.close();
      socket = null;
    },
  };
}
