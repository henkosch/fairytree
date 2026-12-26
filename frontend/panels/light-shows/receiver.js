/* This page as one of the devices that play the music of light shows, from "Play the music here" until it is switched
 * off. It goes on when the panel is closed. And what the server says of the light show and of all these devices
 * (docs/contracts/light-shows.md).
 *
 * The song begins at a moment on the clock of the server, so every device begins it by itself, and one that comes later
 * comes in at the right place.
 */
import { announcer } from '../../data/announcer.js';
import { memory } from '../../data/storage.js';
import { playLikeAFilm } from '../../ui/audio-session.js';
import { openStayAwake } from '../../ui/stay-awake.js';
import { openAudioClock } from './audio-clock.js';
import { beep } from './beeps.js';
import { openServerClock } from './server-clock.js';
import { openSongPlayer } from './song-player.js';

const FOLLOW_MS = 200;
const FIRST_QUESTIONS = 8, SOON_MS = 120;        // what time it is there: several at the beginning
const AGAIN_MS = 3000;                   // before a song is asked for once more
const BEEP = 0.5;                        // as loud as music, not louder
const NOTHING = { show: null, listeners: [], measuring: null };

const seconds = () => performance.now() / 1000;
/** crypto.randomUUID is only there over https. */
const anyId = () => [...crypto.getRandomValues(new Uint8Array(9))].map(byte => byte.toString(36)).join('');
/** What people see of this device first; they can call it something else. */
function usualName() {
  const { userAgent } = navigator;
  const known = [['iPhone'], ['iPad'], ['Android'], ['Windows'], ['Macintosh', 'Mac'], ['CrOS', 'Chromebook'], ['Linux']];
  const [word, name = word] = known.find(([part]) => userAgent.includes(part)) ?? ['Browser'];
  return name;
}

function openReceiver() {
  const kept = memory.get('lightShows');
  const id = anyId();
  let name = kept.name ?? usualName();
  let delay_s = kept.delay_s ?? 0;
  let volume = kept.volume ?? 1;
  let seen = 0;                          // the last change that came from elsewhere
  let requests = null;                   // connection.lightShows
  let home = NOTHING;                    // what the server said last
  let ahead_then_s = 0;                  // and by that how far its clock is ahead of ours, more or less
  let watchers = 0;
  let unwatch = null;
  let on = null;                         // while it plays the music: { context, audioClock, player, timer, leave, end }
  let song = null;                       // the one it has, or is getting: { key, buffer, trouble, asked_s }
  let beeped = '';                       // the beeping it has taken part in
  const serverClock = openServerClock();
  const awake = openStayAwake();
  const listeners = announcer();

  const keep = () => memory.set({ lightShows: { name, delay_s, volume } });

  // ------------------------------------------------------------------ the server
  const state = () => ({ id, name, ready: song?.buffer ? song.key : null, delay_s, volume });
  /** Asks the server something whose answer says what time it was there, too. */
  async function askAndNoteTheTime(question) {
    const sent_s = seconds();
    const answer = await question();
    serverClock.note({ sent_s, received_s: answer.received_s, answered_s: answer.sent_s, got_s: seconds() });
    return answer;
  }
  async function tell() {
    try {
      await askAndNoteTheTime(() => requests.announce({ ...state(), seen }));
    } catch (e) {
      /* it is told again soon: see tellAgain */
    }
  }
  /** If the server does not know how it is: that got lost on the way, or the server was started again. */
  function tellAgain() {
    const known = home.listeners.find(one => one.id === id) ?? null;
    const isKnown = known !== null && known.wanted === null && Object.entries(state()).every(([key, value]) => known[key] === value);
    if (on && !isKnown) tell();
  }
  /** What the clock says at first may have come a slow way. */
  async function askTheTime() {
    for (let i = 0; i < FIRST_QUESTIONS && on; i++) {
      await tell();
      await new Promise(done => setTimeout(done, SOON_MS));
    }
  }
  function hear(message, made_s) {
    home = message;
    ahead_then_s = made_s - seconds();
    const wanted = home.listeners.find(one => one.id === id)?.wanted ?? null;
    if (wanted && wanted.number !== seen) {
      seen = wanted.number;
      change(wanted);
    }
    tellAgain();
    if (on) follow();
    listeners.tell();
  }
  /** As long as somebody wants it: the panel, or this device while it plays. */
  function watch(connection) {
    requests = connection.lightShows;
    if (!watchers++) unwatch = requests.watch(hear);
    return () => {
      if (--watchers) return;
      unwatch();
      home = NOTHING;
    };
  }

  // -------------------------------------------------------------------- the song
  async function load({ id: show, song: key }) {
    const mine = { key, buffer: null, trouble: '', asked_s: seconds() };
    song = mine;
    try {
      const file = await requests.song(show);
      const buffer = await on?.context.decodeAudioData(file);
      mine.buffer = buffer ?? null;
    } catch (e) {
      mine.trouble = e.name === 'EncodingError' ? 'light_shows.song_strange' : 'light_shows.song_missing';
    }
    if (song !== mine || !on) return;
    tell();
    follow();
    listeners.tell();
  }
  function needsSong({ song: key }) {
    if (!key) return false;
    if (song?.key !== key) return true;
    return !!song.trouble && seconds() - song.asked_s > AGAIN_MS / 1000;
  }
  /** On the clock of the sound. */
  const timeOf = server_s => on.audioClock.timeOf(server_s - serverClock.ahead_s(seconds()) - delay_s);
  /** Several times a second, and whenever there is something new. */
  function follow() {
    const { context, audioClock, player } = on, { show } = home;
    if (context.state === 'running') audioClock.look();
    else if (!document.hidden) context.resume().catch(() => {});
    if (show && needsSong(show)) load(show);
    const isDue = show?.phase === 'playing' && song?.key === show.song && !!song.buffer;
    if (!isDue) player.stop();
    if (serverClock.ahead_s(seconds()) === null || context.state !== 'running') return;
    takePartInBeeping();
    if (!isDue) return;
    const { starts_s, from_s, seconds: long } = show;
    player.follow({ buffer: song.buffer, from_s, seconds: long }, timeOf(starts_s - from_s));
  }

  // -------------------------------------------------------------------- the beeps
  /** Without the delay and as loud as can be: that is what is to be heard. */
  function takePartInBeeping() {
    const { measuring } = home;
    if (!measuring || measuring.id === beeped) return;
    beeped = measuring.id;
    const { context } = on, samples = beep(context.sampleRate).map(value => BEEP * value);
    const buffer = context.createBuffer(1, samples.length, context.sampleRate);
    buffer.copyToChannel(samples, 0);
    measuring.order.forEach((who, turn) => {
      if (who !== id) return;
      const time = timeOf(measuring.starts_s + turn * measuring.turn_s + delay_s);
      if (time < context.currentTime) return;
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(context.destination);
      source.start(time);
    });
  }

  // ------------------------------------------------------------------- on and off
  /** Only when somebody presses something: browsers let a page make a sound only then. */
  function start(connection) {
    if (on) return;
    playLikeAFilm(true);
    const context = new AudioContext({ latencyHint: 'playback' });
    const audioClock = openAudioClock(context);
    context.onstatechange = () => {
      audioClock.startOver();
      listeners.tell();
    };
    context.resume().catch(() => {});
    const end = watch(connection);
    const leave = requests.sayWho(id, times => {
      serverClock.note(times);
      tellAgain();
    });
    on = { context, audioClock, player: openSongPlayer(context), timer: setInterval(follow, FOLLOW_MS), leave, end };
    on.player.setVolume(volume);
    awake.start();
    askTheTime();
    listeners.tell();
  }
  function stop() {
    if (!on) return;
    const { context, timer, leave, end } = on;
    on = song = null;
    clearInterval(timer);
    context.onstatechange = null;
    context.close().catch(() => {});
    awake.stop();
    playLikeAFilm(false);
    leave();
    end();
    listeners.tell();
  }
  function change(next) {
    const isShifted = delay_s !== next.delay_s;
    ({ delay_s, volume } = next);
    keep();
    on?.player.setVolume(volume);
    if (isShifted) on?.player.startOver();
  }

  return {
    get now() {
      const { show } = home;
      return {
        id, name, delay_s, volume, home, isOn: !!on,
        isTold: home !== NOTHING,
        /** The browser does not let it sound: after a call, for example, somebody has to press something again. */
        isHeldBack: !!on && on.context.state !== 'running',
        trouble: show && song?.key === show.song ? song.trouble : '',
      };
    },
    /** listen(tell): tell() when anything of that has changed. Returns what ends it. */
    listen: listeners.listen,
    /** watch(connection): asks the server for it. Returns what ends that. */
    watch,
    start,
    stop,
    wake: () => on?.context.resume().catch(() => {}),
    call(next) {
      name = next;
      keep();
      if (on) tell();
    },
    /** { delay_s, volume }, or one of them. */
    set(next) {
      change({ delay_s, volume, ...next });
      if (on) tell();
      listeners.tell();
    },
    /** All devices beep, one after the other: resolves to who does when. This one only listens, so it does not say that it
     * is a device, and still knows what time it is there. */
    haveThemBeep: ({ measure }) => askAndNoteTheTime(measure),
    /** What the clock of the server is ahead of this page's; null while nobody knows. */
    ahead_s: () => serverClock.ahead_s(seconds()),
    /** At which second the light show is; null if there is none, or it has not begun yet. */
    position_s() {
      const { show } = home;
      if (!show || !['playing', 'paused'].includes(show.phase)) return null;
      if (show.phase === 'paused') return show.from_s;
      const now_s = seconds() + (serverClock.ahead_s(seconds()) ?? ahead_then_s);
      return Math.min(show.seconds, show.from_s + Math.max(0, now_s - show.starts_s));
    },
    /** On this page's clock: when the beginning of the song came, or will come, out of the loudspeaker, as far as the page
     * can know; null while it does not play. */
    beginning() {
      const time = on?.player.beginning() ?? null;
      return time === null ? null : time - on.audioClock.timeOf(0) + delay_s;
    },
  };
}
let only = null;
/** There is one for the whole page. */
export const receiverHere = () => (only ??= openReceiver());
