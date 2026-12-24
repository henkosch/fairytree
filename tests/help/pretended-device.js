/* A pretended microphone device: turns a made-up song into the packets that one at the
 * tree would send, and sends them.
 *
 *   openOurs     our addition to the Voice PE: the same arithmetic as packaging/voice-pe/esphome/tree_music/bands.h
 *   openWled     an ESP32 with WLED: what usermods/audioreactive_v1/audio_reactive.cpp does with its usual settings
 *
 * By hand, to try the place on the page:  node tests/help/pretended-device.js PORT [ours|wled] [BPM] [NAME] [ADDRESS]
 * NAME is what ours says of itself, like 0a1b2c, and ADDRESS one of this computer, like 127.0.0.9.
 */
import dgram from 'node:dgram';
import { pathToFileURL } from 'node:url';
import { openSpectrum } from '../../effects/engine/hearing/spectrum.js';
import { ballad, song } from '../../tools/lib/made-up-song.js';
import { until } from '../../shared/node/clock.js';

const BANDS = 16;
/** A packet of the kind that is described in bands.h. */
export function packetOf({ bands, volume = 0, smooth = 0, isPeak = false, count = 0, magnitude = 0, pitch = 0, isOurs = false, name = '' }) {
  const bytes = Buffer.alloc(44);
  bytes.write('00002', 0, 'latin1');
  bytes.writeFloatLE(volume, 8);
  bytes.writeFloatLE(smooth, 12);
  bytes[16] = isPeak ? 1 : 0;
  bytes[17] = count & 255;
  bytes.set(bands, 18);
  if (isOurs) bytes.write('MT', 34, 'latin1');
  bytes.writeFloatLE(magnitude, 36);
  bytes.writeFloatLE(pitch, 40);
  if (name) bytes.fill(0, 36).write(name.slice(0, 3), 36, 'latin1');
  if (name) bytes.write(name.slice(3, 6), 40, 'latin1');
  return bytes;
}

/** Hears the sound, a function of the seconds (tools/lib/made-up-song.js), `step` samples at a time. */
function openEar({ sound, rate, piece, step }) {
  const latest = new Float32Array(piece);
  const strengthsOf = openSpectrum(piece);
  let heard = 0;
  return () => {
    latest.copyWithin(0, step);
    // As the microphone does it: whole numbers of 16 bits.
    for (let i = 0; i < step; i++) {
      const sample = Math.round(32767 * Math.max(-1, Math.min(1, sound(heard++ / rate))));
      latest[piece - step + i] = sample / 32768;
    }
    return { strengths: strengthsOf(latest), fresh: latest.subarray(piece - step) };
  };
}

const OUR_EDGES = [1, 3, 4, 7, 10, 14, 18, 26, 36, 45, 61, 77, 96, 119, 143, 227, 256];
/** Returns { step_s, next }: next() is the next packet, `step_s` how long after the one before. */
export function openOurs(sound, { name = '' } = {}) {
  const RATE = 16000;
  const STEP = 320;
  const hear = openEar({ sound, rate: RATE, piece: 512, step: STEP });
  let smooth = 0;
  let usual = 0;
  let rests = 0;
  let count = 0;
  const asByte = amplitude => Math.floor(254 * Math.sqrt(Math.min(1, amplitude)) + 0.5);
  return {
    step_s: STEP / RATE,
    next() {
      const { strengths, fresh } = hear();
      const powers = Array.from({ length: BANDS }, (_, band) =>
        strengths.subarray(OUR_EDGES[band], OUR_EDGES[band + 1]).reduce((sum, one) => sum + one * one, 0),
      );
      const deep = powers[0] + powers[1] + powers[2];
      rests++;
      const isPeak = deep > 1e-6 && deep > 4 * usual && rests > 5;
      usual += (deep - usual) * 0.03;
      if (isPeak) rests = 0;
      const volume = 255 * Math.sqrt(Math.min(1, Math.sqrt(fresh.reduce((sum, one) => sum + one * one, 0) / STEP)));
      smooth += (volume - smooth) * 0.12;
      return packetOf({
        isOurs: true,
        name,
        bands: powers.map(power => asByte(Math.sqrt(power))),
        volume,
        smooth,
        isPeak,
        count: count++,
      });
    },
  };
}

const WLED_EDGES = [1, 2, 3, 5, 7, 10, 13, 19, 26, 33, 44, 56, 70, 86, 104, 165, 215];
const WLED_PINK = [1.7, 1.71, 1.73, 1.78, 1.68, 1.56, 1.55, 1.63, 1.79, 1.62, 1.8, 2.06, 2.47, 3.35, 6.83, 9.55];
/** The gain is not theirs: here it stands for a microphone and settings that suit the room. */
export function openWled(sound, { gain = 0.5 } = {}) {
  const RATE = 22050;
  const STEP = 512;
  const hear = openEar({ sound, rate: RATE, piece: 512, step: STEP });
  const average = Array(BANDS).fill(0);
  let smooth = 0;
  return {
    step_s: STEP / RATE,
    next() {
      const { strengths, fresh } = hear();
      const bands = average.map((before, band) => {
        const pitches = strengths.subarray(WLED_EDGES[band], WLED_EDGES[band + 1]);
        const damping = { 14: 0.88, 15: 0.7 }[band] ?? 1;
        const now = (4096 * gain * damping * WLED_PINK[band] * pitches.reduce((a, b) => a + b, 0)) / pitches.length;
        // Rises fast, falls slower.
        average[band] = now > before ? 0.75 * now + 0.25 * before : 0.17 * now + 0.83 * before;
        const scaled = Math.min(1023, average[band]) * 0.38 - 6;
        const root = (scaled > 1 ? Math.sqrt(scaled) : 0) * (0.85 + band / 4.5);
        return Math.max(0, Math.min(254, Math.floor((root / 16) * 255)));
      });
      const volume = Math.min(255, 255 * gain * Math.max(...fresh.map(Math.abs)));
      smooth += (volume - smooth) * 0.2;
      return packetOf({ bands, volume, smooth });
    },
  };
}

/** Sends the packets of a device to a port of this computer until it is closed. `delay(number)` is how many
 * milliseconds a packet takes, null for one that is lost. `told(second, at)` hears when the sound of a second of the song
 * was sent. */
export async function openPretendedDevice({ device, port, address = '127.0.0.1', delay = () => 0, told = () => {} }) {
  const socket = dgram.createSocket('udp4');
  await new Promise(done => socket.bind(0, address, done));
  let isClosed = false;
  async function play() {
    const began = performance.now() / 1000;
    const clockAtStart = Number(process.hrtime.bigint()) / 1e9;
    for (let number = 1; !isClosed; number++) {
      const packet = device.next();
      await until(clockAtStart + number * device.step_s);
      if (isClosed) return;
      told(number * device.step_s, (began + number * device.step_s) * 1000);
      const takes = delay(number);
      const send = () => !isClosed && socket.send(packet, port, '127.0.0.1');
      if (takes === 0) send();
      else if (takes !== null) setTimeout(send, takes);
    }
  }
  const playing = play();
  return {
    address,
    async close() {
      if (isClosed) return;
      isClosed = true;
      await playing;
      socket.close();
    },
  };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const [port, kind = 'ours', bpm = '120', name = '0a1b2c', address] = process.argv.slice(2);
  const sound = Number(bpm) < 90 ? ballad({ bpm: Number(bpm) }) : song({ bpm: Number(bpm) });
  const device = kind === 'wled' ? openWled(sound) : openOurs(sound, { name });
  await openPretendedDevice({ device, port: Number(port), address });
  console.log(`${kind} sends to port ${port}. Ctrl+C ends it.`);
}
