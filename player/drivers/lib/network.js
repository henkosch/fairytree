/* Sockets, and who "everybody on the network" is, for drivers that call to all. */
import dgram from 'node:dgram';
import os from 'node:os';

/** Addresses to ask instead of calling to the whole network: for networks where such a call does not get through,
 * and for the tests, which must never reach real lights. Looked up at every use, so a test can set it late. */
export const onlyThese = () => (process.env.TREE_EVERYBODY || '').split(',').filter(Boolean);

/** So many lights a search finds at most: no home has more controllers, and whoever answers under more addresses is none. */
export const MOST_FOUND = 100;

/** This computer in each of its networks: [{ address, netmask }]. */
export const ownPlaces = () =>
  Object.values(os.networkInterfaces()).flat().filter(({ family, internal }) => family === 'IPv4' && !internal);

/** The address that reaches everybody in the network of a place. */
export function broadcastOf({ address, netmask }) {
  const mask = netmask.split('.').map(Number);
  return address.split('.').map((part, i) => Number(part) | (~mask[i] & 255)).join('.');
}

/** Resolves to a UDP socket; without a port it gets a free one. What goes wrong later is no error: the network is
 * away for a moment, and the supervisor notices. */
export function openSocket({ port = 0, address } = {}) {
  return new Promise((resolve, reject) => {
    const socket = dgram.createSocket('udp4');
    socket.once('error', e => {
      socket.close();
      reject(e);
    });
    socket.bind({ port, address, exclusive: true }, () => {
      socket.removeAllListeners('error');
      socket.on('error', () => {});
      resolve(socket);
    });
  });
}
/** For the last picture: nothing comes after it that would make up for a lost one. */
export const REPEATED = 3;
/** Before a socket is closed, or something else must not overtake what it sends: the last packets are still on their
 * way out. */
export const sent = () => new Promise(done => setTimeout(done, 100));
