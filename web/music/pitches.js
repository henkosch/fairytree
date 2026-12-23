/* Which pitches are really there. A phone's small loudspeaker plays no bass, and an old
 * song has hardly any treble. An effect that gives every pitch a place of its own would
 * leave the places of the missing ones dark. So the pitches that are heard share all the
 * places among them, in order from the deepest to the highest.
 *
 * What is there is learnt slowly, and the shares only glide: nobody sees them move.
 */
const FORGETS_S = 12; // a pitch that is not heard any more keeps its place about so long
const LEARNS_S = 4;
const LEAST = 0.02; // what is never heard still has a little, or nothing would be left in silence

/** For `count` bands of pitches and so many places: { learn(levels, lasts_s), spread(levels) }, `levels` how loud each
 * band is, 0 to 1. */
export function openPitches(count, places) {
  const lately = Array(count).fill(1); // the loudest of the last seconds
  const heard = Array(count).fill(1); // the same, but it glides
  return {
    learn(levels, lasts_s) {
      // In silence nothing is learnt: the next song is probably much like the last one.
      if (Math.max(...levels) < 0.1) return;
      levels.forEach((level, i) => {
        lately[i] = Math.max(level, lately[i] * Math.exp(-lasts_s / FORGETS_S));
        heard[i] += (lately[i] - heard[i]) * (1 - Math.exp(-lasts_s / LEARNS_S));
      });
    },
    /** How loud it is at each of the places, 0 to 1. */
    spread(levels) {
      const sizes = heard.map(share => LEAST + share ** 2);
      const total = sizes.reduce((sum, size) => sum + size, 0);
      const loud = Array(places).fill(0);
      let from = 0; // where the band begins, counted in places
      sizes.forEach((size, i) => {
        const to = from + (places * size) / total;
        for (let place = Math.floor(from); place < Math.min(places, to); place++) {
          const share = Math.min(to, place + 1) - Math.max(from, place);
          // Whoever has a third of a place counts there in full; with less it comes and goes softly.
          loud[place] = Math.max(loud[place], levels[i] * Math.min(1, 3 * share));
        }
        from = to;
      });
      return loud;
    },
  };
}
