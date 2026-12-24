/* Finding effects by the words on their cards: the name, the story, and what else is said there.
 * It knows nothing of the page.
 */
const LONG = 4; // letters a word needs before a slip in it is forgiven
const INSIDE_NAMES = 3; // and before it is looked for in the middle of a name, which may be put together of several

const clean = text => text.replaceAll('\u00ad', '').toLowerCase();
/** Without accents. */
const plain = text => text.normalize('NFD').replace(/\p{M}/gu, '');
const wordsOf = text => text.split(/[^\p{L}\p{N}]+/u).filter(Boolean);

const begins = (word, typed) => word.startsWith(typed);
/** The same, but one letter may be wrong, missing or too many, or two of them the wrong way round. */
function nearlyBegins(word, typed) {
  if (word.startsWith(typed)) return true;
  if (typed.length < LONG) return false;
  let same = 0;
  while (word[same] === typed[same]) same++;
  const isRest = (typedFrom, wordFrom) => word.startsWith(typed.slice(typedFrom), wordFrom);
  const areTurned = typed[same] === word[same + 1] && typed[same + 1] === word[same];
  return (
    isRest(same + 1, same + 1) || isRest(same, same + 1) || isRest(same + 1, same) || (areTurned && isRest(same + 2, same + 2))
  );
}

/** By these one finds what moves to sound, whichever language the page speaks. */
export const SOUND_WORDS = 'music sound microphone mic zene zenes hang mikrofon Musik Klang Mikrofon';

/** The ids of the effects in which every word is found, those with all of them in the name first. `cards` are
 * { id, title, story, more }, `more` being further words. Whoever types accents means them, if there is anything like it; only when nothing is found
 * accents are left out, and then slips are forgiven. */
export function search(typed, cards) {
  const wanted = clean(typed);
  const hasAccents = plain(wanted) !== wanted;
  const ways = [
    { read: hasAccents ? clean : text => plain(clean(text)), isLike: begins },
    { read: text => plain(clean(text)), isLike: begins },
    { read: text => plain(clean(text)), isLike: nearlyBegins },
  ];
  for (const { read, isLike } of ways) {
    const words = wordsOf(read(typed));
    const isIn = text => word => wordsOf(read(text)).some(one => isLike(one, word));
    const isInName = ({ title }) => word => isIn(title)(word) || (word.length >= INSIDE_NAMES && read(title).includes(word));
    const byName = cards.filter(card => words.every(isInName(card)));
    const isOnCard = card => word => isInName(card)(word) || isIn(`${card.story} ${card.more ?? ''}`)(word);
    const byStory = cards.filter(card => words.every(isOnCard(card)));
    const found = [...new Set([...byName, ...byStory])];
    if (found.length) return found.map(({ id }) => id);
  }
  return [];
}
