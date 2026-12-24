/* The list of features (docs/features.md) says how many there are of many things, and which. That has to be so in
 * the program, too, and in both languages. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { findDrivers } from '../player/drivers/index.js';
import { LANGUAGES } from '../frontend/ui/i18n.js';
import { BLOCKS } from '../effects/engine/blocks/index.js';
import { PALETTES } from '../effects/engine/recipes/palettes.js';
import { LIMITS } from '../effects/engine/recipes/recipe.js';
import { shows } from '../effects/engine/catalogue/catalogue.js';
import { RATES } from '../shared/frame-rate.js';
import { SHORTEST } from '../shared/password.js';
import { READY as RECIPES } from '../effects/engine/catalogue/recipes.js';
import { MOST_LEDS, READY as SAMPLES } from '../shared/trees/ready.js';

const ROOT = path.join(import.meta.dirname, '..');
const read = file => fs.readFileSync(path.join(ROOT, file), 'utf8').replaceAll('\r\n', '\n');
const LISTS = {
  en: { text: read('docs/features.md'), and: ' and ' },
  hu: { text: read('docs/features.hu.md'), and: ' és ' },
};

const filesIn = (folder, ending = '.js') =>
  fs.readdirSync(path.join(ROOT, folder), { recursive: true }).filter(name => name.endsWith(ending));
/** A number that its file keeps to itself. It is looked for by its name, so the file may move. */
function numberIn(folder, name) {
  const texts = filesIn(folder).map(file => read(path.join(folder, file)));
  const found = texts.flatMap(text => [...text.matchAll(new RegExp(`\\b${name} = (\\d+)[,;]`, 'g'))]);
  assert.equal(found.length, 1, `${name} in ${folder}`);
  return Number(found[0][1]);
}
const inMood = mood => shows().filter(({ effect }) => effect.mood === mood).length;
const TO_SOUND = shows().filter(({ effect }) => effect.sound);
const flashing = shows().filter(show => show.isMarked).length;
const { node } = JSON.parse(read('package.json')).engines;

/** What has to stand there, in both languages. */
const NUMBERS = [
  [`There are ${shows().length} effects: `, `${shows().length} effekt van benne: `],
  [`${inMood('calm')} calm ones, ${inMood('party')} for parties`, `${inMood('calm')} nyugis, ${inMood('party')} bulis`],
  [`${inMood('night')} dim ones for the night`, `${inMood('night')} halvány, éjszakára való`],
  [`of the ${shows().length} these are ${flashing}.`, `a ${shows().length} effektből ilyen ${flashing}.`],
  [`${Object.keys(SAMPLES).length} sample trees`, `${Object.keys(SAMPLES).length} kész, `],
  [`up to ${numberIn('frontend/own', 'MOST_SAMPLES')} of your own`, `legfeljebb ${numberIn('frontend/own', 'MOST_SAMPLES')} sajátot`],
  [`each with up to ${MOST_LEDS} lights`, `egyenként legfeljebb ${MOST_LEDS} égővel`],
  [`videos of ${numberIn('frontend/shell', 'LENGTH_S')} seconds`, `${numberIn('frontend/shell', 'LENGTH_S')} másodperces videót`],
  [`There are ${TO_SOUND.length} effects that move to music`, `${TO_SOUND.length} zenére mozgó effekt van`],
  [`up to ${LIMITS.layers} of them`, `legfeljebb ${LIMITS.layers} rétegből`],
  [`There are ${BLOCKS.length} building blocks`, `${BLOCKS.length} építőelem van`],
  [`one of ${RECIPES.length} templates`, `a ${RECIPES.length} sablon egyikével`],
  [`One of ${PALETTES.length} palettes`, `${PALETTES.length} paletta van`],
  [`through ${filesIn('effects/lessons').length} steps`, `${filesIn('effects/lessons').length} lépésből áll`],
  [`There are ${filesIn('effects/examples').length} examples`, `${filesIn('effects/examples').length} példa van benne`],
  [`up to ${numberIn('server', 'MOST_STRINGS')} strings`, `legfeljebb ${numberIn('server', 'MOST_STRINGS')} füzér`],
  [`up to ${numberIn('server', 'MOST_LEDS')} lights each`, `füzérenként legfeljebb ${numberIn('server', 'MOST_LEDS')}`],
  [`${numberIn('server', 'MOST_LEDS_TOGETHER')} in all`, `összesen legfeljebb ${numberIn('server', 'MOST_LEDS_TOGETHER')} égővel`],
  [`up to ${numberIn('server', 'MOST_TREES')} trees`, `legfeljebb ${numberIn('server', 'MOST_TREES')} fát`],
  [`at least ${SHORTEST} characters`, `legalább ${SHORTEST} karakteres`],
  [`between ${RATES[0]} and ${RATES.at(-1)}`, `${RATES[0]} és ${RATES.at(-1)} között`],
  [`speaks ${Object.keys(LANGUAGES).length} languages`, `${Object.keys(LANGUAGES).length} nyelven használható`],
  [`Node.js ${node.replace('>=', '')} or newer`, `Node.js ${node.replace('>=', '')}-ös vagy újabb`],
];

const textsOf = async (language, file) => (await import(`../shared/locales/${language}/${file}.js`)).default;

for (const [i, [language, { text, and }]] of Object.entries(LISTS).entries()) {
  const says = part => assert.ok(text.includes(part), `the list in ${language} does not say: ${part}`);
  const asList = names => `${names.slice(0, -1).join(', ')}${and}${names.at(-1)}`;

  test(`the numbers in the list of features are those of the program: ${language}`, () => {
    for (const parts of NUMBERS) says(parts[i]);
  });

  test(`it names every language, effect that moves to music and building block: ${language}`, async () => {
    const nameOf = new Intl.DisplayNames(language, { type: 'language' });
    says(`: ${asList(Object.keys(LANGUAGES).map(id => nameOf.of(id)))}.`);
    const effects = await textsOf(language, 'effects');
    const names = TO_SOUND.map(({ id }) => `*${effects[id].title}*`);
    assert.ok(names.every(name => text.includes(name)), names.join());
    const lab = await textsOf(language, 'lab');
    says(`: ${asList(BLOCKS.map(({ id }) => `*${lab.blocks[id].name}*`))}.`);
  });

  test(`its table has every kind of lights, as the page calls them: ${language}`, async () => {
    const drivers = await findDrivers(() => {}, [path.join(ROOT, 'player', 'drivers')]);
    const simulated = (await textsOf(language, 'setup')).simulated_kind;
    const names = drivers.map(({ id, name }) => (id === 'simulated' ? simulated : (name[language] ?? name)));
    const rows = [...text.matchAll(/^\| (.+?) \|/gm)].map(([, first]) => first).slice(1);
    assert.deepEqual(rows.sort(), names.sort());
  });
}

test('both lists have the same entries and the same numbers in every part', () => {
  const partsOf = ({ text }) =>
    text.split(/^## /m).map(part => ({
      entries: part.match(/^- /gm)?.length ?? 0,
      numbers: (part.replace(/\]\([^)]*\)/g, '').match(/\d+(?:\.\d+)*/g) ?? []).sort(),
    }));
  assert.deepEqual(partsOf(LISTS.hu), partsOf(LISTS.en));
});
