/* What the lights need to know of this moment, from how strong the sound is in each
 * band of pitches: how loud it is, in the measure of this room; the same for the
 * deep, the middle and the high notes; and the beats. Where the bands come from is
 * all the same here: the page works them out of the samples of its microphone
 * (page-ear.js), and a microphone device sends them finished (device-ear.js).
 *
 * What an effect gets of it: sound.js.
 */
import { openBeats } from './beats.js';
import { openHeard } from './heard.js';
import { openPitches } from './pitches.js';
import { openSteadiness } from './restlessness.js';
import { openIdleSound } from './idle-sound.js';
import { openScale } from './scale.js';
import { PITCHES, SILENCE, flowAfter } from './sound.js';

const PARTS = ['level', 'bass', 'middle', 'treble'];

const SOFTER_S = 0.13; // so slowly a level sinks: what the lights show has to glide
const SWELLS_S = 0.25;
const CALMS_S = 1.4;
const JUST_NOW_S = 0.1;
const RESTS_AFTER_S = 0.3; // so long it has to be quiet: the light of the last sound still fades then

/** There is music as long as the song is so loud, or there are so many beats in so many seconds. */
const MUSIC = { swell: 0.35, beats: 5, seconds: 10 };

const NOTHING = { parts_db: Object.fromEntries(PARTS.map(part => [part, -Infinity])) };
/** Where the parts are between the deepest notes and the highest. */
const HIGH = { level: 0.5, bass: 0, middle: 0.5, treble: 1 };

/** `bands` are those in which the beats are looked for: { isDeep, counts } for each (beats.js). `apart` says how many
 * pieces of sound one has to go back until they have nothing in common any more, and `least_db` what makes a beat
 * (beats.js). `room` is how strong a silent room is, { parts_db, bands_db } as in hear(), and `far_db` how far above
 * the quiet something has to be, to be as loud as can be (scale.js). While it is quiet the effect goes on softly (idle-sound.js); what the ear says of itself stays true:
 * `loudness`, `still_s`, `counted`. */
export function openSoundFeatures({ bands, apart, least_db, room, far_db }) {
  const scaleIn = room_db => ({ scale: openScale({ apart, room_db, far_db }), shown: 0 });
  const parts = PARTS.map(part => scaleIn(room.parts_db[part]));
  const singleBands = room.bands_db.map(room_db => scaleIn(room_db));
  const steadinessOf = openSteadiness({ count: bands.length, apart });
  const pitches = openPitches(bands.length, PITCHES);
  const rest = openIdleSound();
  const beats = openBeats({ bands, apart, least_db });
  const remembered = openHeard();
  let time = 0;
  let caution = 1; // so many times as much as usual a sound has to stand out of the quiet
  let piece = SILENCE; // the latest one, as in sound.js
  let lastHeard = SILENCE; // the latest of what really came: others know of no more
  let present = 0; // how far all of the sound stands out of the room, whatever is usual in this music
  let loudness = 0; // the swell of that
  let isPlayed = false; // there are beats enough for music
  let isSteady = false; // it goes on as a machine does
  let musicAt = 0; // the second at which there was music for the last time
  let stirredAt = -Infinity; // and at which anything stood out of the quiet

  const sunk = (before, now, lasts_s) => Math.max(now, before * Math.exp(-lasts_s / SOFTER_S));
  /** How loud a part or a band is now for this music, 0 to 1. */
  function levelOf(one, db, lasts_s) {
    one.scale.hear(db, lasts_s, { isPlayed, isSteady, caution });
    one.shown = sunk(one.shown, one.scale.inSong, lasts_s);
    return one.shown;
  }
  /** The same for what is really there, `loudnessOf(high)` at least. */
  function pitchesOf(bands_db, lasts_s, loudnessOf) {
    const levels = singleBands.map((one, i) => levelOf(one, bands_db[i], lasts_s));
    pitches.learn(levels, lasts_s);
    return pitches.spread(levels).map((loud, i) => Math.max(loud, loudnessOf(i / (PITCHES - 1))));
  }
  const swollen = (swell, level, lasts_s) =>
    swell + (level - swell) * (1 - Math.exp(-lasts_s / (level > swell ? SWELLS_S : CALMS_S)));

  function take({ parts_db, bands_db, lasts_s }) {
    time += lasts_s;
    isPlayed = beats.heardSince(time - MUSIC.seconds) >= MUSIC.beats;
    if (!bands_db.includes(-Infinity)) isSteady = steadinessOf(bands_db, lasts_s);
    const heard = parts.map((one, i) => levelOf(one, parts_db[PARTS[i]], lasts_s));
    present = sunk(present, parts[0].scale.inRoom, lasts_s);
    loudness = swollen(loudness, present, lasts_s);
    const { loudnessOf, stroke } = rest(time, lasts_s, time - stirredAt > RESTS_AFTER_S);
    const [level, bass, middle, treble] = heard.map((loud, i) => Math.max(loud, loudnessOf(HIGH[PARTS[i]])));
    const swell = swollen(piece.swell, Math.max(present, loudnessOf(HIGH.level)), lasts_s);
    const flow = flowAfter(lastHeard, time - lastHeard.at);
    const pitchesNow = pitchesOf(bands_db, lasts_s, loudnessOf);
    const before = beats.counted;
    beats.hear(bands_db, { time, lasts_s, countFrom_db: singleBands.map(({ scale }) => scale.strikesFrom) });
    if (loudness > MUSIC.swell || isPlayed) musicAt = time;
    if (loudness > MUSIC.swell || beats.counted > before) stirredAt = time;
    if (stroke) beats.makeUp({ time, ...stroke });
    piece = { at: time, level, bass, middle, treble, swell, pitches: pitchesNow, flow, beat: beats.latest() };
    remembered.add([piece]);
  }

  return {
    /** A piece of sound that lasts so long: `parts_db` how strong it is in dB, { level, bass, middle, treble }, and
     * `bands_db` each of the bands. */
    hear(sound) {
      take(sound);
      lastHeard = piece;
    },
    /** For so long nothing came. */
    hearNothing: lasts_s => take({ ...NOTHING, bands_db: bands.map(() => -Infinity), lasts_s }),
    /** From -1, where a sound has to stand out twice as much, to 1, where half as much is enough. */
    setSensitivity(value) {
      caution = 2 ** -value;
    },
    /** The seconds of sound so far. */
    get time() {
      return time;
    },
    /** For how many seconds there has been no music. */
    get quiet_s() {
      return time - musicAt;
    },
    /** For how many seconds nothing has stood out of the quiet, music or not. This tells at once that a song is over;
     * `quiet_s` waits some seconds more, for beats that are far apart. */
    get still_s() {
      return time - stirredAt;
    },
    /** Whether anything stands out of it just now. */
    get isHeard() {
      return time - stirredAt < JUST_NOW_S;
    },
    /** How many beats there were. */
    get counted() {
      return beats.counted;
    },
    /** How loud it has been lately, 0 to 1: the `swell` without what is made up. */
    get loudness() {
      return loudness;
    },
    /** The latest piece, as it can be sent to others: its times are those of `time`. */
    get piece() {
      return piece;
    },
    /** What an effect gets of this moment, or of one so many seconds after the last piece. */
    now: (after_s = 0) => remembered.at(time + after_s),
  };
}
