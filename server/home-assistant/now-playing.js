/* What a tree shows just now, by its name, and who decided that: for the part "Now playing" in Home Assistant. */

/** The words for it, in the language of a text finder (names.js). */
export const wordsIn = text => ({
  off: text('entities.off'),
  timetable: text('entities.by_timetable'),
  group: text('entities.by_group'),
  hand: text('entities.by_hand'),
  music: text('entities.by_music'),
  program: text('entities.by_program'),
  moment: text('entities.by_moment'),
});
const nameIn = (list, id) => list.find(one => one.id === id)?.name;

/** What covers the show: { by, name }, the name only if it has one. Null: the show itself is seen. */
function coverOf({ live, music: isToMusic, received, music_device: device }, { music }) {
  if (live) return { by: isToMusic ? 'music' : 'program' };
  if (received.shown) return { by: 'program' };
  return device.shown ? { by: 'music', name: nameIn(music, device.effect) } : null;
}
/** { playing, by, by_text } for the state of a tree (tree.js). All null while a pattern measures the tree. */
export function nowPlaying(state, names) {
  const { words, shows } = names, cover = coverOf(state, names);
  const about = (playing, by) => ({ playing, by, by_text: words[by] });
  if (cover) return about(cover.name ?? words[cover.by], cover.by);
  if (state.show.id === null) return about(words.off, state.by);
  const name = nameIn(shows, state.show.id);
  return name ? about(name, state.moment?.covers ? 'moment' : state.by) : { playing: null, by: null, by_text: null };
}
