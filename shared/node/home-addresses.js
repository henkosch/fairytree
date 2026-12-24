/* Which addresses can only be at home: whoever sends us something has to have one
 * (server/lib/udp-listener.js), and so have the lights (server/trees/string-entries.js), also those that a search
 * finds (player/drivers). Neither a page nor a file nor an answer from the network may have this program send to
 * somebody on the internet, or to other programs on this computer.
 */
import net from 'node:net';

const HOME = new net.BlockList(), THIS_COMPUTER = new net.BlockList();
// RFC 1918 and 3927, and for IPv6 RFC 4193 and 4291.
for (const [address, bits] of [['10.0.0.0', 8], ['172.16.0.0', 12], ['192.168.0.0', 16], ['169.254.0.0', 16]]) {
  HOME.addSubnet(address, bits);
}
for (const [address, bits] of [['fc00::', 7], ['fe80::', 10]]) HOME.addSubnet(address, bits, 'ipv6');
THIS_COMPUTER.addSubnet('127.0.0.0', 8);
THIS_COMPUTER.addAddress('::1', 'ipv6');

/** The pretended lights of the tests are on this computer, and for them somebody has to say so. */
const mayBeHere = () => process.env.TREE_LOOPBACK === '1';
const isIn = (list, address) => list.check(address, net.isIPv6(address) ? 'ipv6' : 'ipv4');

/** A packet from the internet, should one get here, has another address. All that we hear is IPv4. */
export const isFromHome = address => net.isIPv4(address) && (isIn(HOME, address) || isIn(THIS_COMPUTER, address));

/** A name that only the network at home gives. Its last part has to begin with a letter: otherwise it is an address in one
 * of its odd forms, for the network takes 134744072 and 0x8.0x8.0x8.0x8 for one, too. */
function isHomeName(name) {
  if (!/^(?:[\w-]+\.)*[a-z][\w-]*$/i.test(name) || /(^|\.)localhost$/i.test(name)) return false;
  return !name.includes('.') || /\.(?:local|lan|internal|home\.arpa)$/i.test(name);
}
/** Whether lights can be there. */
export function isHomeAddress(address) {
  if (typeof address !== 'string' || address.length > 100) return false;
  if (!net.isIP(address)) return isHomeName(address);
  return isIn(THIS_COMPUTER, address) ? mayBeHere() : isIn(HOME, address);
}
