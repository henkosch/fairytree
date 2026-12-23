/* For the tools that draw shows without a page: our effects and recipes, and
 * those somebody made: own-NAME is data/effects/NAME.js, and a name that ends
 * in .json is a file with a recipe of the effect lab. */
import fs from 'node:fs';
import path from 'node:path';
import { find, isMeasuring, load, loadOwn, placeOf, setOwn, shows } from '../player/effects.js';
import { effectsOf, idOf, readTexts } from '../player/own-files.js';
import { checkRecipe } from '../web/effects/recipes/recipe.js';

/** What an id of putUp is called: a recipe has the name of its file. */
export const label = id => files.get(id) ?? id;
const files = new Map();

/** Puts a tree up and gets these ids ready (without any: all of ours). Returns
 * them, or ends the tool with a plain word about what is wrong. */
export async function putUp(
  layout,
  asked,
  data = process.env.TREE_DATA || path.join(import.meta.dirname, '..', 'data'),
) {
  await load(layout);
  const folder = path.join(path.resolve(data), 'effects');
  const stop = why => {
    console.error(why);
    process.exit(2);
  };
  const recipes = asked
    .filter(id => id.endsWith('.json'))
    .map((file, k) => {
      const { recipe, problems } = fs.existsSync(file)
        ? checkRecipe(fs.readFileSync(file, 'utf8'))
        : stop('no such file: ' + file);
      if (!recipe) stop(`${file} is not a good recipe:\n` + problems.map(p => '  ' + JSON.stringify(p)).join('\n'));
      files.set(`r-file_${k + 1}`, path.basename(file));
      return { ...recipe, id: `r-file_${k + 1}` };
    });
  setOwn({ recipes });
  let read = 0;
  asked = asked.map(id => (id.endsWith('.json') ? recipes[read++].id : id));
  const wanted = asked.filter(id => id.startsWith('own-'));
  if (wanted.length) {
    const own = fs.existsSync(folder)
      ? effectsOf(
          readTexts(
            folder,
            fs.readdirSync(folder).filter(f => f.endsWith('.js')),
          ).texts,
          folder,
        )
      : [];
    for (const id of wanted) {
      const code = own.find(e => (e.id ?? idOf(e.file)) === id);
      if (code?.problem) stop(`${code.file}: ${code.problem.message}`);
      if (!code) stop(`unknown: ${id}; there is no ${path.join(folder, id.slice(4) + '.js')}`);
      try {
        await loadOwn(code);
      } catch (e) {
        const { file = code.file, line } = placeOf(e, code);
        stop(`${file}${line ? ', line ' + line : ''}: ${e.message}`);
      }
    }
  }
  const unknown = asked.filter(id => !find(id));
  if (unknown.length) stop('unknown: ' + unknown.join(', '));
  return asked.length
    ? asked
    : shows()
        .map(s => s.id)
        .filter(id => !isMeasuring(id));
}
