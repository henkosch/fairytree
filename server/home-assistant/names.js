/* What Home Assistant calls our shows, groups and trees: the same as our page, in one language. Home Assistant knows
 * them by these names only, so of two that are called the same one gets a number.
 */
import fs from 'node:fs';
import path from 'node:path';

const LOCALES = path.join(import.meta.dirname, '..', '..', 'shared', 'locales');
export const LANGUAGES = fs.readdirSync(LOCALES);
const FILES = ['effects', 'groups', 'ui', 'entities', 'music'];
/** Stands where nobody has translated something yet (frontend/ui/i18n.js). */
const TO_TRANSLATE = 'TO TRANSLATE';
/** The groups that come with the program have no name of their own. */
const OUR_GROUPS = {
  favourites: 'ui.favourites',
  'g-calm': 'groups.calm',
  'g-party': 'groups.party',
  'g-night': 'groups.night',
};
/** Home Assistant takes this word for "nobody knows", in capitals or not. */
const NOTHING = 'none';

/** A text by a key like 'groups.calm', undefined if there is none. */
function find(texts, key) {
  const text = key.split('.').reduce((inside, part) => inside?.[part], texts);
  return typeof text === 'string' && text !== TO_TRANSLATE ? text : undefined;
}
const textsOf = async language => Object.fromEntries(await Promise.all(FILES.map(async file => (
  [file, (await import(`../../shared/locales/${language}/${file}.js`)).default]
))));

/** A key for a name, the way Home Assistant compares: letter by letter, but for that one word. */
const keyOf = name => (name.toLowerCase() === NOTHING ? NOTHING : name);
/** [{ id, name }] with every name once, and none of `taken`: the first keeps it, the next gets a number. */
export function distinct(entries, taken = []) {
  const used = new Set([NOTHING, ...taken].map(keyOf));
  // First everybody whose name is still free: a number must not take the name of somebody after it.
  const isFirst = entries.map(({ name }) => {
    const isFree = !used.has(keyOf(name));
    used.add(keyOf(name));
    return isFree;
  });
  return entries.map(({ id, name }, i) => {
    if (isFirst[i]) return { id, name };
    let n = 2;
    while (used.has(`${name} ${n}`)) n++;
    used.add(`${name} ${n}`);
    return { id, name: `${name} ${n}` };
  });
}

/** Resolves to the names in a language. Where it lacks one, the English one stands in. */
export async function openNames(language) {
  const [spoken, english] = await Promise.all([textsOf(language), textsOf('en')]);
  // Some titles say where a long word can be parted.
  const text = key => (find(spoken, key) ?? find(english, key) ?? key).replaceAll('\u00ad', '');
  const inOrder = new Intl.Collator(language, { numeric: true }).compare;

  function nameOfShow({ effect, name, titles }) {
    if (titles) return titles[language] ?? titles.en ?? Object.values(titles)[0];
    return name ?? text(`effects.${effect.id}.title`);
  }
  return {
    text,
    /** `shows` as in the catalogue (find), first those that keep their name: [{ id, name }], as in a dictionary. */
    ofShows(shows) {
      const named = distinct(shows.map(show => ({ id: show.id, name: String(nameOfShow(show)) })));
      return named.sort((a, b) => inOrder(a.name, b.name));
    },
    /** `groups` as in the book, in their order. `none`: what is chosen if no group takes turns. */
    ofGroups: (groups, none) => distinct(
      groups.map(({ id, name }) => ({ id, name: name || text(OUR_GROUPS[id] ?? 'groups.nameless') })),
      [none],
    ),
    /** `effects` that follow music (effects/music/index.js), in their order. */
    ofMusic: effects => distinct(effects.map(({ id }) => ({ id, name: text(`music.effects.${id}.title`) }))),
    /** `list`: all trees of the home, [{ id, name }]. A single one is just called the tree. */
    ofTree(list, id) {
      const i = list.findIndex(tree => tree.id === id);
      if (list[i]?.name) return list[i].name;
      return list.length === 1 ? text('entities.tree') : text('ui.tree_n').replace('{n}', i + 1);
    },
  };
}
