/* Runs beside the page, in the browser's audio thread, and hands on what the
 * microphone hears, a hundredth of a second at a time: so it comes evenly, also while
 * the page is busy or behind another tab. */
/* global AudioWorkletProcessor, registerProcessor */
const PIECE = 512; // samples; as many as effects/engine/hearing/page-ear.js looks at together, at the usual rates

class Ear extends AudioWorkletProcessor {
  piece = new Float32Array(PIECE);
  filled = 0;

  /** The browser comes with 128 samples at a time. What it wants to hear in return stays silent. */
  process([[samples]]) {
    if (!samples) return true;
    this.piece.set(samples, this.filled);
    this.filled += samples.length;
    if (this.filled < PIECE) return true;
    this.port.postMessage(this.piece, [this.piece.buffer]);
    this.piece = new Float32Array(PIECE);
    this.filled = 0;
    return true;
  }
}
registerProcessor('ear', Ear);
