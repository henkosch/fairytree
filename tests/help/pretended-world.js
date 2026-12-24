/* A pretended world for the supervisor (player/supervisor/supervisor.js): time that passes when
 * it is told to, lights and players that are only objects, and everything that
 * happens written down. So an hour with a power cut takes milliseconds, and is the
 * same every time. Import it before the supervisor.
 */
import { EventEmitter } from 'node:events';
import { registerHooks } from 'node:module';

const { setImmediate: soon } = globalThis;
const PLAYER_STARTS_MS = 300;
const ANSWER_MS = 20;

export const world = {
  time: 0, // seconds since the start
  heard: [], // { at, what, ... } in order
  // { id, address, isOn, showsFrames, never: its driver does not come to an end, loses: so many of the next answers, refuses: never shows our frames,
  //   says: more of what its driver answers, clings: its driver fails when it is to let go }
  lamps: [],
  users: {}, // who has opened the lights at an address
  players: [], // the processes, in the order in which they were started
  namesLost: 0, // so many of the next answers to "who is there?"
};
let timers = [];
let count = 0;
const note = (what, more = {}) => world.heard.push({ at: Math.round(100 * world.time) / 100, what, ...more });

// ---------------------------------------------------------------- time
function addTimer(call, ms, every) {
  const timer = { at: world.time + ms / 1000, order: count++, call, every, unref: () => timer };
  timers.push(timer);
  return timer;
}
function removeTimer(timer) {
  timers = timers.filter(other => other !== timer);
}
const wait = ms => new Promise(done => addTimer(done, ms));
/** Until nothing happens any more in this moment. */
async function settled() {
  for (let i = 0; i < 4; i++) await new Promise(done => soon(done));
}
/** Lets so many seconds pass. */
export async function pass(seconds) {
  const end = world.time + seconds;
  for (;;) {
    await settled();
    const due = timers.filter(timer => timer.at <= end + 1e-9);
    if (!due.length) break;
    const [next] = due.sort((a, b) => a.at - b.at || a.order - b.order);
    world.time = Math.max(world.time, next.at);
    if (next.every) Object.assign(next, { at: next.at + next.every / 1000, order: count++ });
    else removeTimer(next);
    next.call();
  }
  world.time = end;
}

// -------------------------------------------------------------- lights
/** Whether they answer in time. */
async function answers(lamp, timeout) {
  const isLost = !lamp?.isOn || lamp.loses > 0;
  if (lamp?.isOn && isLost) lamp.loses--;
  await wait(isLost ? timeout : ANSWER_MS);
  return !isLost;
}
const lampAt = address => world.lamps.find(lamp => lamp.address === address);
export const driver = {
  id: 'pretended',
  async discover({ timeout, address }) {
    note(address ? 'who is there?' : 'looks everywhere');
    const asked = world.lamps.filter(lamp => !address || lamp.address === address);
    if (address && world.namesLost > 0) {
      world.namesLost--;
      await wait(timeout);
      return [];
    }
    const found = await Promise.all(asked.map(async lamp => ((await answers(lamp, timeout)) ? lamp : null)));
    if (!asked.length) await wait(timeout);
    return found.filter(Boolean).map(({ id, address: its }) => ({ id, address: its }));
  },
  async open({ address, leds }) {
    // As with Twinkly: whoever logs in ends the login of the one before.
    const user = {};
    const users = (world.users[address] ??= new Set()).add(user);
    if (users.size > 1) note('two have the same lights', { address });
    return {
      leds,
      async start() {
        note('lights started', { address });
        const lamp = lampAt(address);
        lamp.showsFrames = !lamp.refuses;
        if (lamp.says?.on === false) lamp.says = { on: true };
      },
      async stop() {
        note('lights given back', { address });
      },
      async health({ timeout, wasOff }) {
        note('how are you?', { address, wasOff });
        const lamp = lampAt(address);
        if (lamp?.never) await new Promise(() => {});
        if (!(await answers(lamp, timeout))) return { ok: false, detail: 'no answer' };
        return { ok: true, detail: '', ready: lamp.showsFrames, ...lamp.says };
      },
      close() {
        users.delete(user);
        if (lampAt(address)?.clings) throw new Error('it is stuck');
      },
    };
  },
};

// ------------------------------------------------------------- players
function fork(program, [n]) {
  const player = Object.assign(new EventEmitter(), {
    n: Number(n),
    pid: 100 + world.players.length,
    connected: true,
    stdout: new EventEmitter(),
    stderr: new EventEmitter(),
    hangs: false,
    held: false,
    says: { fps: 30, late: 0, points: 100, on: true, begun: 1 }, // once a second
    news: [], // what it was told
  });
  const report = () => player.hangs || player.emit('message', { ...player.says, held: player.held });
  const reports = addTimer(report, 1000, 1000);
  /** Ends it, as a mistake or a signal would. */
  player.end = (code, signal = null) => {
    if (!player.connected && player.isOver) return;
    Object.assign(player, { connected: false, isOver: true });
    removeTimer(reports);
    player.emit('exit', code, signal);
  };
  player.send = news => {
    player.news.push(news);
    if (news.hold === undefined) return player.hears?.(news);
    player.held = news.hold;
    if (player.held) addTimer(report, 10);
    player.hears?.(news);
  };
  player.kill = signal => player.end(null, signal);
  player.disconnect = () => {
    player.connected = false;
    if (!player.hangs) addTimer(() => player.end(0), 50);
  };
  addTimer(() => player.emit('message', { ready: true }), PLAYER_STARTS_MS);
  world.players.push(player);
  note('player started', { n: player.n });
  return player;
}

// ------------------------------------------------ in place of the real ones
Object.assign(globalThis, {
  setTimeout: (call, ms = 0) => addTimer(call, ms),
  setInterval: (call, ms) => addTimer(call, ms, ms),
  clearTimeout: removeTimer,
  clearInterval: removeTimer,
  pretended: { fork, log: (...what) => note(what.join(' ')), now: () => 1000 + world.time },
});
const INSTEAD = {
  'node:child_process': `export const { fork } = pretended;
    export { execFile, spawn } from 'node:child_process';`,
  'shared/node/log.js': `export const { log } = pretended;
    export const hideLights = () => {};`,
  'shared/node/clock.js': `export const { now } = pretended;
    export const sleep = ms => new Promise(done => setTimeout(done, ms));`,
};
registerHooks({
  resolve(name, context, next) {
    const meant = name.replace(/^(?:\.\.\/)+/, '');
    const isInstead = meant in INSTEAD && context.parentURL?.includes('/player/');
    return isInstead ? { url: `pretended:${meant}`, format: 'module', shortCircuit: true } : next(name, context);
  },
  load(url, context, next) {
    if (!url.startsWith('pretended:')) return next(url, context);
    return { format: 'module', source: INSTEAD[url.slice('pretended:'.length)], shortCircuit: true };
  },
});
