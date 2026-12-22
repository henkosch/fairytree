/* Nobody holds a phone quite still. So every frame is laid over a reference
 * picture, by the lights themselves: those lit in a frame are always some of
 * those in the reference.
 *
 * A move { a, b, dx, dy } says where a point of the reference is in a frame:
 * turned and scaled by (a, b), and shifted by (dx, dy). It is found in two
 * steps: first the lights vote for a shift, then the turn, scale and shift that
 * lay the pairs over each other best are worked out (least squares over a
 * similarity transform).
 */
import { cells } from './lights.js';

const STILL = { a: 1, b: 0, dx: 0, dy: 0 };
const REACH = 15;                       // pixels: a phone moves no farther than this from one frame to the next
const NEAR = 16;                        // the size of the squares in which lights are looked up: at least REACH
const ENOUGH = 8;                       // lights: with fewer nothing is said about a move
const MATCHING = 0.35;                  // the part of the lights that must have a partner
const TRUSTED = 200 * 200;              // so much the turn of the frame before counts: that of few pairs may be wrong

/** Where a point of the reference is in the frame: [u, v]. */
export const inFrame = ({ a, b, dx, dy }, u, v) => [a * u - b * v + dx, b * u + a * v + dy];
/** Where a light of the frame is in the reference: [u, v]. */
function inReference({ a, b, dx, dy }, light) {
  const u = light.u - dx, v = light.v - dy, scale = a * a + b * b;
  return [(a * u + b * v) / scale, (a * v - b * u) / scale];
}

/** The move of every frame against the reference, which was taken at frame `start`; null where it
 * was lost. `lights` has those of each frame. */
export function follow(lights, reference, start) {
  const known = cells(NEAR), moves = new Array(lights.length).fill(null);
  for (const light of reference) known.put(light);
  const go = (from, step) => {
    let guess = STILL;
    for (let k = from; k >= 0 && k < lights.length; k += step) {
      moves[k] = moveOf(known, lights[k], guess);
      guess = moves[k] ?? guess;
    }
  };
  go(start, 1);
  go(start - 1, -1);
  return moves;
}
/** The move of the nearest frame that was not lost, the ones before first. */
export function nearestMove(moves, k) {
  for (let away = 1; away < moves.length; away++) {
    const move = moves[k - away] ?? moves[k + away];
    if (move) return move;
  }
  return STILL;
}

function moveOf(known, lights, guess) {
  if (lights.length < ENOUGH) return null;
  let move = shiftedBy(guess, vote(known, lights, guess)), pairs = [];
  // Closer and closer.
  for (const reach of [4, 3, 2]) {
    pairs = pairsWithin(reach, known, lights, move);
    if (pairs.length < ENOUGH) return null;
    move = bestFit(pairs, move);
  }
  return pairs.length / lights.length > MATCHING ? move : null;
}

/** The shift, in whole pixels of the reference, that most pairs of lights agree on. */
function vote(known, lights, guess) {
  const width = 2 * REACH + 1, votes = new Float32Array(width * width);
  for (const light of lights) {
    const [u, v] = inReference(guess, light);
    for (const other of known.near(u, v)) {
      const column = Math.round(u - other.u) + REACH, row = Math.round(v - other.v) + REACH;
      if (column < 1 || row < 1 || column >= width - 1 || row >= width - 1) continue;
      // Half a vote for the pixels around it.
      for (let dx = -1; dx <= 1; dx++) {
        for (let dy = -1; dy <= 1; dy++) votes[(row + dy) * width + column + dx] += dx || dy ? 0.5 : 1;
      }
    }
  }
  let most = 0;
  for (let i = 1; i < votes.length; i++) if (votes[i] > votes[most]) most = i;
  return [most % width - REACH, Math.floor(most / width) - REACH];
}
function shiftedBy(guess, [u, v]) {
  const [dx, dy] = inFrame({ ...guess, dx: 0, dy: 0 }, u, v);
  return { ...guess, dx: guess.dx + dx, dy: guess.dy + dy };
}
/** Each light of the frame with the nearest one of the reference: [reference, light]. */
function pairsWithin(reach, known, lights, move) {
  const pairs = [];
  for (const light of lights) {
    const [u, v] = inReference(move, light);
    let nearest = null, least = reach * reach;
    for (const other of known.near(u, v)) {
      const away = (u - other.u) ** 2 + (v - other.v) ** 2;
      if (away < least) {
        least = away;
        nearest = other;
      }
    }
    if (nearest) pairs.push([nearest, light]);
  }
  return pairs;
}
/** The move that lays the pairs over each other with the least squares. */
function bestFit(pairs, before) {
  const mean = of => pairs.reduce((sum, pair) => sum + of(pair), 0) / pairs.length;
  const fromU = mean(([from]) => from.u), fromV = mean(([from]) => from.v);
  const toU = mean(([, to]) => to.u), toV = mean(([, to]) => to.v);
  let along = 0, across = 0, size = 0;
  for (const [from, to] of pairs) {
    const u = from.u - fromU, v = from.v - fromV, movedU = to.u - toU, movedV = to.v - toV;
    along += u * movedU + v * movedV;
    across += u * movedV - v * movedU;
    size += u * u + v * v;
  }
  const a = (along + TRUSTED * before.a) / (size + TRUSTED), b = (across + TRUSTED * before.b) / (size + TRUSTED);
  return { a, b, dx: toU - (a * fromU - b * fromV), dy: toV - (b * fromU + a * fromV) };
}

/** Adds a frame to a sum of pictures, moved back onto the reference. */
export function overlay(frame, move, sum, width, height) {
  for (let y = 0; y < height; y++) {
    let u = -move.b * y + move.dx, v = move.a * y + move.dy;
    for (let x = 0; x < width; x++, u += move.a, v += move.b) {
      const column = Math.floor(u), row = Math.floor(v);
      if (column < 0 || row < 0 || column >= width - 1 || row >= height - 1) continue;
      // Between four pixels, by how near each one is.
      const at = row * width + column, right = u - column, down = v - row;
      sum[y * width + x] += (frame[at] * (1 - right) + frame[at + 1] * right) * (1 - down)
        + (frame[at + width] * (1 - right) + frame[at + width + 1] * right) * down;
    }
  }
}
