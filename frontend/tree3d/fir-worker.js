/* Grows the fir beside the page, so the page never freezes, and sends each piece as it is ready. */
import { growFir } from './fir.js';

onmessage = ({ data: { shape, leds, dress } }) => {
  for (const piece of growFir(shape, leds, dress)) {
    const buffers = [piece.needles, piece.solid].flatMap(part => (part ? Object.values(part).map(a => a.buffer) : []));
    postMessage(piece, buffers);
  }
  postMessage('grown');
};
