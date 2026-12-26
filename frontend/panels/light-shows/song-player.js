/* Plays a song so that its beginning lies at a given moment, and keeps it there: two clocks never go quite alike, and
 * the page learns better by and by what time it is on the server. A little too early or too late is made up for by
 * playing so little slower or faster that nobody hears it. For more than that it jumps.
 */
const SOON_S = 0.08;                     // it takes the browser a moment to begin
const GOOD_S = 0.003;                    // so exact is good enough
const JUMPS_S = 0.05;
const MOST = 0.002;                      // so much faster or slower: a thirtieth of a semitone
const CATCHES_UP_S = 5;                  // in so long, if that is enough
const JOIN_S = 0.04, END_S = 0.3;        // fades, so that nothing clicks

export function openSongPlayer(context) {
  const loudness = context.createGain();
  loudness.connect(context.destination);
  let playing = null;                    // { source, gain, begins, from: { time, second }, rate }

  /** On the clock of the sound: when its beginning was, by where it is now. */
  function beginning() {
    const { from, rate } = playing;
    const time = Math.max(context.currentTime, from.time);
    return time - (from.second + (time - from.time) * rate);
  }
  function setRate(rate) {
    if (rate === playing.rate) return;
    const time = context.currentTime, { from } = playing;
    playing.from = { time, second: from.second + (time - from.time) * playing.rate };
    playing.rate = rate;
    playing.source.playbackRate.value = rate;
  }
  function end(fade_s) {
    if (!playing) return;
    const { source, gain: { gain } } = playing, time = context.currentTime;
    playing = null;
    gain.cancelScheduledValues(time);
    gain.setValueAtTime(gain.value, time);
    gain.linearRampToValueAtTime(0, time + fade_s);
    source.stop(time + fade_s);
  }
  function begin(song, zero) {
    const { buffer, from_s, seconds } = song;
    const earliest = context.currentTime + SOON_S;
    const isInTime = zero + from_s >= earliest;
    const time = isInTime ? zero + from_s : earliest, second = time - zero;
    if (second >= Math.min(seconds, buffer.duration)) return;
    const source = context.createBufferSource(), gain = context.createGain();
    source.buffer = buffer;
    source.connect(gain).connect(loudness);
    gain.gain.setValueAtTime(second > 0 ? 0 : 1, time);
    if (second > 0) gain.gain.linearRampToValueAtTime(1, time + JOIN_S);
    const over = zero + seconds;
    if (over - END_S > time + JOIN_S) {
      gain.gain.setValueAtTime(1, over - END_S);
      gain.gain.linearRampToValueAtTime(0, over);
    }
    source.start(time, second);
    source.stop(over);
    playing = { source, gain, from: { time, second }, rate: 1 };
  }

  return {
    /** Several times a second. `song` is { buffer, from_s, seconds }: from which second on it is played, and up to which.
     * `zero` is the moment of its beginning, on the clock of the sound. */
    follow(song, zero) {
      if (!playing) return begin(song, zero);
      const late_s = beginning() - zero;           // it is so much too late
      const hasBegun = context.currentTime >= playing.from.time;
      if (Math.abs(late_s) > (hasBegun ? JUMPS_S : GOOD_S)) {
        if (!hasBegun && playing.from.time - context.currentTime < SOON_S) return;
        end(JOIN_S);
        begin(song, zero);
      } else if (hasBegun) {
        const needed = Math.abs(late_s) < GOOD_S ? 0 : late_s / CATCHES_UP_S;
        setRate(1 + Math.max(-MOST, Math.min(MOST, needed)));
      }
    },
    /** When its beginning was, on the clock of the sound; null while nothing plays. */
    beginning: () => (playing ? beginning() : null),
    stop: () => end(END_S),
    /** 0 to 1. */
    setVolume: volume => loudness.gain.setTargetAtTime(volume, context.currentTime, JOIN_S),
    /** The delay was changed: that is to be heard at once. */
    startOver: () => end(JOIN_S),
  };
}
