/* Finding effects by the words on their cards (frontend/shell/search.js). */
import assert from 'node:assert/strict';
import test from 'node:test';
import { SOUND_WORDS, search } from '../frontend/shell/search.js';

const CARDS = [
  { id: 'forge', title: 'Csillagkovács', story: 'Szikrák szállnak a műhelyből, ahol a hold is melegszik.' },
  { id: 'moon', title: 'Holdfény és gyertya\u00adfény', story: 'A hold ezüst.' },
  { id: 'snow', title: 'Hóesés 3D', story: 'Nagy pelyhek hullanak a fenyőre.' },
  { id: 'lava', title: 'Láva', story: 'Tűz a mélyben, hó sehol.' },
  { id: 'mine', title: 'Peti gyertyái', story: 'Saját effekt az Effektműhelyből.' },
];
const find = typed => search(typed, CARDS);

test('a name or a word of the story is enough, and names come first', () => {
  assert.deepEqual(find('hold'), ['moon', 'forge']);
  assert.deepEqual(find('GYERTYA'), ['moon', 'mine']);
  assert.deepEqual(find('gyertyafény'), ['moon'], 'the title says where it may be parted');
  assert.deepEqual(find('kovács'), ['forge'], 'also in the middle of a name');
  assert.deepEqual(find('hó 3d'), ['snow'], 'every word has to be there');
  assert.deepEqual(find('saját'), ['mine']);
});

test('accents may be left out; whoever types them means them', () => {
  assert.deepEqual(find('tuz'), ['lava']);
  assert.deepEqual(find('hoeses'), ['snow']);
  assert.deepEqual(find('hó'), ['snow', 'lava'], 'and not the moon');
  assert.deepEqual(find('lává'), ['lava'], 'a wrong one is no harm');
});

test('one slip is forgiven, when nothing is written like that', () => {
  for (const typed of ['gyetya', 'gyerrtya', 'gyertla', 'gyetrya', 'gyertyafeny']) assert.ok(find(typed).includes('moon'), typed);
  assert.deepEqual(find('hld'), [], 'short words have to be right');
  assert.deepEqual(find('mikulás'), []);
});

test('the further words of a card are found, too, after its name and its story', () => {
  const cards = [{ id: 'marbles', title: 'Golyópálya', story: 'Üveggolyók.', more: SOUND_WORDS }, { id: 'box', title: 'Zenedoboz', story: '' }];
  assert.deepEqual(search('zene', cards), ['box', 'marbles']);
  for (const word of ['music', 'Musik', 'microphone', 'mikrofon', 'zenés']) assert.deepEqual(search(word, cards), ['marbles'], word);
});
