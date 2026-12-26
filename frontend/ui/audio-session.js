/* What an iPhone lets the page do with sound; other browsers do not ask. A page that plays "like a film" is heard also
 * while the phone is set to silent. But then it gets no microphone, so while one listens it has to be told otherwise.
 */
let isFilm = false;
let ears = 0;                            // how many microphones listen

function tell() {
  if (!navigator.audioSession) return;
  const usual = isFilm ? 'playback' : 'auto';
  navigator.audioSession.type = isFilm && ears ? 'play-and-record' : usual;
}
export function playLikeAFilm(on) {
  isFilm = on;
  tell();
}
/** Before a microphone is asked for, until `signal` says that it is over. */
export function listenUntil(signal) {
  ears++;
  tell();
  signal.addEventListener('abort', () => {
    ears--;
    tell();
  }, { once: true });
}
