/* For the tools that draw shows without a page: our effects and recipes, and
 * those somebody made: own-NAME is data/effects/NAME.js, and a name that ends
 * in .json is a file with a recipe of the effect lab. What moves to sound gets the
 * made-up rhythm. */
import fs from 'node:fs';
import path from 'node:path';
import { layoutInUse, useLayout } from '../../player/drawing/built-in-effects.js';
import { openEffectRun } from '../../player/drawing/effect-run.js';
import { find, isMeasuring, setOwn, shows } from '../../server/shows/catalogue.js';
import { effectsOf, idOf, readTexts } from '../../server/shows/own-effect-files.js';
import { placesOf } from '../../effects/engine/draw.js';
import { checkRecipe } from '../../effects/engine/recipes/recipe.js';
import { runFlashes } from '../../effects/engine/flashing.js';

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
  const places = Object.fromEntries(names.sort().map(name => [name, path.join(folder, name)]));
  const found = effectsOf(readTexts(places).texts);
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
  const unknown = ids.filter(id => !codes.has(id) && !find(id));
  if (unknown.length) stop('unknown: ' + unknown.join(', '));
  return ids.length
    ? ids
    : shows()
        .map(show => show.id)
        .filter(id => !isMeasuring(id));
}

/** Draws one of these on the tree that was put up: { frames(from, count, { fps, string }), flashes(), close() }.
 * Ends the tool if it cannot even start. */
export async function drawingOf(id) {
  const code = codes.get(id);
  const { effect, params } = code ? { effect: { id }, params: {} } : find(id);
  const run = openEffectRun({ effect: effect.id, code });
  await run.ready.catch(e => stop(inWords(e)));
  return {
    frames: (from, count, how) => run.frames(from, count, params, how),
    flashes: () => runFlashes(run, placesOf(layoutInUse()), params),
    close: run.close,
  };
}

/** An effect that somebody wrote, once putUp has it, as the server knows it: { show, code }. Ends the tool if it does not
 * work. */
export async function ownEffect(id) {
  const code = codes.get(id), run = openEffectRun({ effect: id, code });
  try {
    const { defaults, sound = false } = await run.ready;
    return { show: { id, effect: { id, defaults, sound }, params: {} }, code };
  } catch (e) {
    return stop(inWords(e));
  } finally {
    run.close();
  }
}
