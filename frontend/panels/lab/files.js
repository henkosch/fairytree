/* Recipes as files: they are data, so one may take them from anybody. */
import { LIMITS, checkRecipe, compactRecipe } from '../../../effects/engine/recipes/recipe.js';
import { NEW } from '../../../effects/engine/catalogue/recipes.js';
import { chooseFile, saveFile } from '../../ui/files.js';
import { has, t } from '../../ui/i18n.js';

/** Small letters, digits and -, for every system. */
const fileName = name =>
  name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^\w]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase() || 'effect';

export function exportRecipe(recipe) {
  saveFile(`${fileName(recipe.name)}.json`, JSON.stringify(compactRecipe(recipe), null, 2) + '\n', 'application/json');
}

/** What is wrong with a recipe (checkRecipe), as a sentence. */
function sentenceFor(problem) {
  const name = `lab.settings.${problem.setting}.name`;
  return t(`lab.problems.${problem.problem}`, { ...problem, setting: has(name) ? t(name) : problem.setting });
}
/** The text of a file as a recipe. Whatever its id was, it gets a new one here. */
export function read(text) {
  let given = text;
  if (text.length <= LIMITS.text) {
    try {
      const found = JSON.parse(text.replace(/^\uFEFF/, ''));
      if (found && typeof found === 'object' && !Array.isArray(found)) given = { ...found, id: NEW };
    } catch (e) {
      /* checkRecipe() says it better */
    }
  }
  return checkRecipe(given);
}
/** Lets somebody choose a file: `begin(recipe)` gets what is in it, or `refuse(sentences)` what is wrong with it. */
export function importRecipe({ begin, refuse }) {
  chooseFile('.json,application/json', async file => {
    // One that is much too large is not even read.
    const text = file.size > 10 * LIMITS.text ? ' '.repeat(LIMITS.text + 1) : await file.text();
    const { recipe, problems } = read(text);
    if (recipe) begin(recipe);
    else refuse(problems.map(sentenceFor));
  });
}
