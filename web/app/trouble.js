/* What is wrong just now, in one line on the picture. */
import { t } from './i18n.js';
import { titleOf, treeName } from './names.js';

/** The strings that do not answer, each by its name or its number. */
function lostStrings(strings = []) {
  const names = strings.map(({ ok, name }, i) => (ok === false ? name || t('ui.string_n', { n: i + 1 }) : null));
  return names.filter(Boolean);
}
/** The trees that the server cannot use. */
const failedTrees = (trees = []) => trees.filter(one => one.failed).map(({ id }) => treeName(trees, id));

/** What the connection's last news say is wrong; '' if all is well. */
export function troubleText(state) {
  if (!state) return '';
  if (!state.answers) return t('ui.server_gone');
  if (state.stopped) return t('ui.stopped', { title: titleOf(state.stopped) });
  const lost = lostStrings(state.strings);
  if (lost.length) return t('ui.strings_gone', { names: lost.join(', ') });
  const failed = failedTrees(state.trees);
  if (failed.length) return t('ui.tree_failed', { names: failed.join(', ') });
  return '';
}
