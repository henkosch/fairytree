/* Films a tree that exists only in the computer, the way a hand holds a phone,
 * while its LEDs blink their numbers: for trying the whole scan. Needs ffmpeg. */
import { spawn } from 'node:child_process';
import { look } from '../../server/scan/worker/camera.js';
import { FPS } from '../../server/scan/worker/decode.js';
import { ffmpeg } from '../../server/lib/ffmpeg.js';
import { Random, noise } from '../../shared/math/random.js';
import { SCAN, codeFor, litIn } from '../../effects/measuring/scan.js';
import { HEIGHT, WIDTH, pointsOf, visible } from './made-up-scan.js';

const GRAIN_LENGTH = 1 << 16;
const REACH = 9; // how many pixels around an LED get light from it

/** Films a layout for some seconds; resolves when the video is written. `sharing`: for each string how many LEDs next
 * to each other blink one number. */
export async function film(layout, camera, file, { seed = 1, seconds = 20, sharing = layout.strings.map(() => 1) } = {}) {
  const chance = Random(seed * 31);
  const points = pointsOf(layout);
  const flat = points.flat();
  const numbers = numbersOf(layout, sharing);
  const code = codeFor(numbers.at(-1) + 1);
  const isSeen = visible(layout, camera, chance);
  const begins_s = chance.uniform(0, 6);
  const addGrain = grainBy(chance);
  const room = darkRoom(seed);
  const writer = openWriter(file);

  for (let frame = 0; frame < seconds * FPS; frame++) {
    const time = frame / FPS;
    const slot = Math.floor((time + begins_s) / SCAN.slot_s) % code.slots;
    const held = inHand(camera, seed, time);
    const gain = 1 + 0.2 * Math.sin(0.7 * time + seed); // the phone adjusting to the light
    const light = room.slice();
    points.forEach((_, led) => {
      if (!isSeen[led] || !litIn(code, numbers[led], slot)) return;
      const [right, down] = look(held, flat, 3 * led);
      paintLed(light, right + WIDTH / 2, down + HEIGHT / 2, gain);
    });
    await writer.write(addGrain(light));
  }
  await writer.end();
}

/** The number that each LED blinks. */
function numbersOf({ strings }, sharing) {
  let first = 0;
  return strings.flatMap(({ points }, s) => {
    const numbers = points.map((_, led) => first + Math.floor(led / sharing[s]));
    first = numbers.at(-1) + 1;
    return numbers;
  });
}

/** The phone as a hand holds it at a time: it sways a little, and turns a little. */
function inHand(camera, seed, time) {
  function sway(line, size) {
    const slow = noise(seed * 10 + line, 0.7 * time) - 0.5;
    const quick = noise(seed * 10 + line + 5, 4 * time) - 0.5;
    return size * 2 * (slow + 0.3 * quick);
  }
  const { R, C } = camera;
  const [nod, shake, roll] = [sway(1, 0.012), sway(2, 0.012), sway(3, 0.012)];
  const [right, down, ahead] = [R.slice(0, 3), R.slice(3, 6), R.slice(6)];
  // The turns are small, so each row only moves a little towards the others.
  const towards = (row, first, by, second, bySecond) =>
    row.map((value, i) => value + by * first[i] + bySecond * second[i]);
  return {
    ...camera,
    C: C.map((value, axis) => value + sway(6 + axis, 0.35)),
    R: [
      ...towards(right, down, roll, ahead, -shake),
      ...towards(down, right, -roll, ahead, nod),
      ...towards(ahead, right, shake, down, -nod),
    ],
  };
}

/** Dark furniture behind the tree. */
function darkRoom(seed) {
  const room = new Float32Array(WIDTH * HEIGHT);
  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) {
      room[y * WIDTH + x] = 8 + 14 * noise(seed, x / 90) * noise(seed + 1, y / 70);
    }
  }
  return room;
}
/** A bright point, and a wide faint glow around it. */
function paintLed(light, centreX, centreY, gain) {
  const column = Math.round(centreX);
  const row = Math.round(centreY);
  for (let y = Math.max(0, row - REACH); y <= Math.min(HEIGHT - 1, row + REACH); y++) {
    for (let x = Math.max(0, column - REACH); x <= Math.min(WIDTH - 1, column + REACH); x++) {
      const squared = (x - centreX) ** 2 + (y - centreY) ** 2;
      light[y * WIDTH + x] += gain * (170 * Math.exp(-squared / 3.5) + 16 * Math.exp(-squared / 60));
    }
  }
}
/** What a phone's picture has in the dark, another one in every frame. Returns the bytes of the picture. */
function grainBy(chance) {
  const grain = new Float32Array(GRAIN_LENGTH).map(() => 7 * chance.random());
  return light => {
    const picture = new Uint8ClampedArray(light.length);
    const from = Math.floor(chance.random() * 1e4);
    for (let i = 0; i < picture.length; i++) picture[i] = light[i] + grain[(i * 7 + from) % GRAIN_LENGTH];
    return picture;
  };
}

/** Takes grey pictures one after the other and makes a video of them. */
function openWriter(file) {
  const input = ['-f', 'rawvideo', '-pix_fmt', 'gray', '-s', `${WIDTH}x${HEIGHT}`, '-r', String(FPS), '-i', 'pipe:0'];
  const output = ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', file];
  const child = spawn(ffmpeg(), ['-v', 'error', '-y', ...input, ...output]);
  const done = new Promise((resolve, reject) => {
    child.on('error', reject);
    child.on('close', code => (code === 0 ? resolve() : reject(new Error('ffmpeg ' + code))));
  });
  return {
    async write(picture) {
      if (!child.stdin.write(picture)) await new Promise(next => child.stdin.once('drain', next));
    },
    end() {
      child.stdin.end();
      return done;
    },
  };
}
