/* For the tools that draw shows without a page: our effects and recipes, and
 * those somebody made: own-NAME is data/effects/NAME.js, and a name that ends
 * in .json is a file with a recipe of the effect lab. music-NAME is one of the
 * effects that follow music (effects/music), with a made-up song at 120 beats a minute, and
 * music-NAME@phone with the same song out of the loudspeaker of a phone. */
import fs from 'node:fs';
import path from 'node:path';
import { layoutInUse, useLayout } from '../../player/effects.js';
import { openRun } from '../../player/run.js';
import { find, isMeasuring, setOwn, shows } from '../../server/catalogue.js';
import { effectsOf, idOf, readTexts } from '../../server/own-files.js';
import { placesOf, strings } from '../../effects/engine/draw.js';
import { checkRecipe } from '../../effects/engine/recipes/recipe.js';
import { flashWatcher, pictureOf, runFlashes } from '../../effects/engine/flashing.js';
import { openHearing } from '../../effects/engine/hearing/hearing.js';
import { MUSIC_EFFECTS, drawMusic } from '../../effects/music/index.js';
import { RATE, samplesOf, song, throughPhone } from './made-up-song.js';

const USUAL_DATA = path.join(import.meta.dirname, '..', '..', 'data');
const files = new Map(); // id -> the file of a recipe
const codes = new Map(); // id -> the text of an effect somebody wrote

/** What an id of putUp is called: a recipe has the name of its file. */
export const label = id => files.get(id) ?? id;

function stop(...lines) {
  console.error(lines.join('\n'));
  process.exit(2);
}
/** What is wrong with an effect somebody wrote, and where. */
export function inWords(error) {
  const { file, line, message } = { ...error.problem, message: error.message };
  return [file, line && `line ${line}`].filter(Boolean).join(', ') + (file ? ': ' : '') + message;
}

function readRecipe(file) {
  if (!fs.existsSync(file)) stop('no such file: ' + file);
  const { recipe, problems } = checkRecipe(fs.readFileSync(file, 'utf8'));
  if (!recipe) stop(`${file} is not a good recipe:`, ...problems.map(p => '  ' + JSON.stringify(p)));
  const id = `r-file_${files.size + 1}`;
  files.set(id, path.basename(file));
  return { ...recipe, id };
}
function readCodes(ids, folder) {
  const names = fs.existsSync(folder) ? fs.readdirSync(folder).filter(name => name.endsWith('.js')) : [];
  const found = effectsOf(readTexts(folder, names).texts);
  for (const id of ids) {
    const code = found.find(one => (one.id ?? idOf(one.file)) === id);
    if (!code) stop(`unknown: ${id}; there is no ${path.join(folder, id.slice('own-'.length) + '.js')}`);
    if (code.problem) stop(`${code.file}: ${code.problem.message}`);
    codes.set(id, code);
  }
}

/** Puts a tree up and gets these ids ready (without any: all of ours). Returns
 * them, or ends the tool with a plain word about what is wrong. */
export async function putUp(layout, asked, data = process.env.TREE_DATA || USUAL_DATA) {
  useLayout(layout);
  const recipes = [];
  const ids = asked.map(name => {
    if (!name.endsWith('.json')) return name;
    recipes.push(readRecipe(name));
    return recipes.at(-1).id;
  });
  setOwn({ recipes });
  readCodes(
    ids.filter(id => id.startsWith('own-')),
    path.join(path.resolve(data), 'effects'),
  );
  const unknown = ids.filter(id => !codes.has(id) && !find(id) && !followsMusic(id));
  if (unknown.length) stop('unknown: ' + unknown.join(', '));
  return ids.length
    ? ids
    : shows()
        .map(show => show.id)
        .filter(id => !isMeasuring(id));
}

const MUSIC = 'music-';
const FROM_PHONE = '@phone';
const musicEffect = id => MUSIC_EFFECTS.find(effect => MUSIC + effect.id === id.replace(FROM_PHONE, ''));
const followsMusic = id => !!musicEffect(id);
/** The pictures of an effect that follows music. A moment is only known to whoever has heard all before it, so going back
 * means to listen anew. */
function openMusicDrawing(effect, openSound) {
  const PIECE_S = 0.01;
  let sound = openSound();
  let hearing = openHearing({ rate: RATE });
  let heard = 0; // pieces of sound
  const sizes = strings().map(string => string.length);
  function pictureAt(second) {
    if (second < heard * PIECE_S - PIECE_S) {
      sound = openSound();
      hearing = openHearing({ rate: RATE });
      heard = 0;
    }
    while ((heard + 1) * PIECE_S <= second) hearing.hear(samplesOf(sound, PIECE_S, heard++ * PIECE_S));
    return drawMusic(effect, second, hearing.now()).flat(2);
  }
  return {
    async frames(from, count, { fps = 30 } = {}) {
      const pictures = Array.from({ length: count }, (_, i) => pictureAt((from + i) / fps));
      return { frames: Uint8Array.from(pictures.flat()), ms: 1 };
    },
    async flashes() {
      const watch = flashWatcher(strings());
      for (let number = 0; number < 30 * 30; number++) {
        if (watch(pictureOf(Uint8Array.from(pictureAt(number / 30)), sizes), number).score >= 1) return true;
      }
      return false;
    },
    close() {},
  };
}

/** Draws one of these on the tree that was put up: { frames(from, count, { fps, string }), flashes(), close() }.
 * Ends the tool if it cannot even start. */
export async function drawingOf(id) {
  if (followsMusic(id)) return openMusicDrawing(musicEffect(id), () => (id.endsWith(FROM_PHONE) ? throughPhone(song()) : song()));
  const code = codes.get(id);
  const { effect, params } = code ? { effect: { id }, params: {} } : find(id);
  const run = openRun({ effect: effect.id, code });
  await run.ready.catch(e => stop(inWords(e)));
  return {
    frames: (from, count, how) => run.frames(from, count, params, how),
    flashes: () => runFlashes(run, placesOf(layoutInUse()), params),
    close: run.close,
  };
}
