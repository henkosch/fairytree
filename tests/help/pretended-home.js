/* The home network of the tests: this computer only. Imported before a driver or
 * a server is used, it sees to it that whoever calls to everybody only calls here.
 */
process.env.TREE_LOOPBACK = '1';
process.env.TREE_EVERYBODY ??= '127.0.0.2,127.0.0.3,127.0.0.4,127.0.0.5';
/** Microphone devices are heard only from this computer, at whatever port is free
 * (server/inputs/microphone-devices.js). */
process.env.SOUND_AT ??= '127.0.0.1:0';
