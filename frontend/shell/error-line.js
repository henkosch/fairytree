/* What is wrong just now, in one line on the picture: what somebody tried and
 * could not be done, or else what the connection tells. */
import { loadHomeAssistant } from '../data/sign-in-again.js';
import { byId } from '../ui/dom.js';
import { t } from '../ui/i18n.js';
import { titleOf, treeName } from '../ui/names.js';

const SAID_MS = 10000; // so long it stays what went wrong: the next try may do better

/** Why a string is dark (`detail` in docs/api/openapi.json), and the key of what is said about it. */
const DARK = {
  'port taken': 'ui.strings_taken',
  'another string': 'ui.strings_other',
  settings: 'ui.strings_wrong',
  overlaps: 'ui.strings_overlap',
  'not possible here': 'ui.strings_not_here',
  // With these the lights answer.
  'no player': 'ui.no_player',
  'taken over': 'ui.strings_override',
  'switched off': 'ui.strings_off',
  'turned down': 'ui.strings_faint',
  'not shown': 'ui.strings_not_shown',
};
/** What is wrong with the strings, each by its name or its number; '' if nothing is. Of several troubles it is the
 * one of the first string: the others are said when that is put right. */
function stringsText(strings = []) {
  const keys = strings.map(({ ok, detail }) => DARK[detail] ?? (ok === false ? 'ui.strings_gone' : null));
  const key = keys.find(Boolean);
  if (!key) return '';
  const names = strings.map(({ name }, i) => name || t('ui.string_n', { n: i + 1 }));
  return t(key, { names: names.filter((_, i) => keys[i] === key).join(', ') });
}
/** What the server could not save for later, and does not wait for an answer to say so (`unsaved` in http.md). */
const UNSAVED = { brightness: 'ui.unsaved_brightness', show: 'ui.unsaved_show' };
/** The trees that the server cannot use. */
const failedTrees = (trees = []) => trees.filter(one => one.failed).map(({ id }) => treeName(trees, id));

/** What the connection's last news say is wrong; '' if all is well. */
export function troubleText(state) {
  if (!state) return '';
  if (!state.answers) return t(state.isShutOut ? 'ui.shut_out' : 'ui.server_gone');
  if (state.stopped) return t('ui.stopped', { title: titleOf(state.stopped) });
  const dark = stringsText(state.strings);
  if (dark) return dark;
  const failed = failedTrees(state.trees);
  if (failed.length) return t('ui.tree_failed', { names: failed.join(', ') });
  const unsaved = (state.unsaved ?? []).map(what => UNSAVED[what]).filter(Boolean);
  return unsaved.length ? t(unsaved[0]) : '';
}

/** `redraw()` draws the page anew. */
export function openErrorLine({ realTree, redraw }) {
  let said = ''; // the key of what went wrong
  let timer = 0;
  byId('reloadOuter').addEventListener('click', loadHomeAssistant);
  /** Says what went wrong, by the key of its text, for a while; '' takes it back. */
  function say(key) {
    clearTimeout(timer);
    if (key) timer = setTimeout(say, SAID_MS, '');
    if (key === said) return;
    said = key;
    redraw();
  }
  return {
    say,
    draw() {
      const text = said ? t(said) : troubleText(realTree.state);
      // It is read out whenever it is written.
      if (byId('trouble').textContent !== text) byId('trouble').textContent = text;
      byId('reloadOuter').hidden = !!said || !realTree.state?.isShutOut;
    },
  };
}
