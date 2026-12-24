/* Many LEDs want their colours in another order than red, green, blue. */

/** Returns a function that puts the colours of a frame into this order ('GRB'), into a new frame. */
export function inOrder(order) {
  const places = [...order].map(letter => 'RGB'.indexOf(letter));
  return frame => {
    const out = new Uint8Array(frame.length);
    for (let led = 0; led < frame.length; led += 3) {
      for (let i = 0; i < 3; i++) out[led + i] = frame[led + places[i]];
    }
    return out;
  };
}
