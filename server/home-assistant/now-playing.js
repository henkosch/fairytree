/* What a tree shows just now, by its name, and who decided that: for the part "Now playing" in Home Assistant. */

/** The words for it, in the language of a text finder (names.js). */
export const wordsIn = text => ({
  off: text('entities.off'),
  timetable: text('entities.by_timetable'),
  group: text('entities.by_group'),
  hand: text('entities.by_hand'),
  program: text('entities.by_program'),
  moment: text('entities.by_moment'),
});
const nameIn = (list, id) => list.find(one => one.id === id)?.name;

/** { playing, by, by_text } for the state of a tree (trees/tree.js). All null while a pattern measures the tree. */
export function nowPlaying(state, names) {
  const { words, shows } = names;
  const about = (playing, by) => ({ playing, by, by_text: words[by] });
  // Its pictures cover the show, and what they are called nobody knows.
  if (state.live || state.received.shown || ['playing', 'paused'].includes(state.light_show?.phase)) return about(words.program, 'program');
  if (state.show.id === null) return about(words.off, state.by);
  const name = nameIn(shows, state.show.id);
  return name ? about(name, state.moment?.covers ? 'moment' : state.by) : { playing: null, by: null, by_text: null };
}
