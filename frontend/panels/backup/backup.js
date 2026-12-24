/* Everything that is set, saved as a file, and restored from one: for moving to another
 * computer, and for those without Home Assistant, whose backups have it all. The
 * server makes the file and checks it (docs/contracts/http.md, settings-backup). */
import { LARGEST_FILE, fileNameOf, fileTextOf } from '../../../shared/settings-file.js';
import { button, careful, el } from '../../ui/dom.js';
import { chooseFile, saveFile } from '../../ui/files.js';
import { focusOn, keyed, rebuild } from '../../ui/rebuild.js';

export const title = 'backup.title';

const JSON_FILE = 'application/json';
/** The parts of a file that can be wrong, in the server's words (server/backup/settings-check.js). */
const PARTS = {
  file: 'backup.part_file',
  home: 'backup.part_home',
  trees: 'backup.part_trees',
  brightness: 'backup.part_brightness',
  receive: 'backup.part_receive',
  music: 'backup.part_music',
  timetable: 'backup.part_timetable',
  look: 'backup.part_look',
  strings: 'backup.part_strings',
  layout: 'backup.part_layout',
  groups: 'backup.part_groups',
  profiles: 'backup.part_profiles',
  recipes: 'backup.part_recipes',
  effects: 'backup.part_effects',
};
/** What else the server refuses. */
const REFUSED = {
  newer: 'backup.newer',
  'not ours': 'backup.not_ours',
  measuring: 'backup.measuring',
  busy: 'backup.busy',
  'too large': 'backup.too_large',
  'nothing to undo': 'backup.nothing_to_undo',
  'changed meanwhile': 'backup.changed_meanwhile',
  'the lights are not played from here': 'backup.not_here',
  'not saved': 'ui.not_saved',
};

export function open(box, { connection, page, t }) {
  const note = (key, values) => el('p', { className: 'note' }, t(key, values));
  const row = (...children) => el('div', { className: 'row' }, ...children);
  let chosen = null; // { file, about }: whoever chose it is asked whether to use it
  let before = null; // what was set before the last time, or null
  let isWorking = false;
  let said = null; // { text, isGood, at }: `at` is the button it belongs to, by its key
  let isClosed = false;

  const sayAt = (at, text) => {
    said = { at, text, isGood: false };
  };
  const done = (at, key) => {
    said = { at, text: t(key), isGood: true };
  };
  /** What went wrong, for people. */
  function troubleOf({ refused, status, reason, answer = {} }) {
    if (!refused) return t('setup.no_answer');
    if (status === 413) return t('backup.too_large');
    // The body of a request was no JSON.
    if (status === 400 && !answer.part && !REFUSED[reason]) return t('backup.not_ours');
    if (!answer.part) return t(REFUSED[reason] ?? 'backup.failed', { version: answer.version });
    return t(reason === 'cannot be saved' ? 'backup.cannot_save' : 'backup.wrong', whatIsWrong(answer));
  }
  /** The part and the reason, as an answer of the server has them. */
  const whatIsWrong = ({ part, name, reason }) => ({
    part: t(PARTS[part] ?? PARTS.file) + (name ? ` (${name})` : ''),
    reason,
  });
  /** Has the server do something, and draws what came of it. The focus goes to `next()`, the key of a control; what
   * went wrong is said there, too. */
  async function work(act, next) {
    isWorking = true;
    said = null;
    draw();
    try {
      await act();
    } catch (e) {
      sayAt(next(), troubleOf(e));
    }
    isWorking = false;
    if (isClosed) return;
    draw();
    focusOn(box, next(), { preventScroll: false });
  }
  const atQuestion = () => (chosen ? 'question' : 'choose');

  const save = () =>
    work(async () => {
      const settings = await connection.backup.get();
      saveFile(fileNameOf(new Date(settings.saved)), fileTextOf(settings), JSON_FILE);
      done('save', 'backup.saved');
    }, () => 'save');
  const choose = () => chooseFile(`.json,${JSON_FILE}`, look);
  function look(given) {
    chosen = null;
    if (given.size > LARGEST_FILE) {
      sayAt('choose', t('backup.too_large'));
      draw();
      return;
    }
    const file = new Blob([given], { type: JSON_FILE });
    work(async () => {
      chosen = { file, about: await connection.backup.check(file) };
    }, atQuestion);
  }
  const restore = () =>
    work(async () => {
      const { file } = chosen;
      await connection.backup.restore(file);
      chosen = null;
      done('choose', 'backup.restored');
      before = await connection.backup.before();
    }, atQuestion);
  const undo = () =>
    work(async () => {
      try {
        await connection.backup.undo(before.saved);
        done('choose', 'backup.undone');
      } finally {
        // Also if it was refused: somebody else may have restored something meanwhile.
        before = await connection.backup.before();
      }
    }, atQuestion);
  function cancel() {
    chosen = null;
    said = null;
    draw();
    focusOn(box, 'choose');
  }

  // ------------------------------------------------------------ what is drawn
  function wordAt(key) {
    if (said?.at !== key) return null;
    return el('p', { className: said.isGood ? 'line good' : 'line', role: 'status', textContent: said.text });
  }
  const dateOf = saved =>
    new Date(saved).toLocaleString(document.documentElement.lang, { dateStyle: 'long', timeStyle: 'short' });
  /** Whether one can go back afterwards; if not, why. */
  const wayBackAfter = obstacle =>
    obstacle
      ? el('p', { className: 'line' }, t('backup.no_way_back', whatIsWrong(obstacle)))
      : el('p', {}, t('backup.kept'));
  function contentsOf({ trees, strings, leds, slots, groups, effects, profiles, recipes }) {
    const lines = [
      t('backup.has_trees', { n: trees }),
      t('backup.has_strings', { n: strings, leds }),
      t('backup.has_effects', { n: effects + profiles + recipes }),
      t('backup.has_groups', { n: groups }),
      t('backup.has_slots', { n: slots }),
    ];
    return el('ul', { className: 'backup-contents' }, ...lines.map(line => el('li', {}, line)));
  }
  function question({ about }) {
    const head = keyed('question', el('h3', { tabIndex: -1 }, t('backup.question')));
    const yes = button(t(isWorking ? 'backup.restoring' : 'backup.yes'), restore, 'plain main');
    const no = button(t('backup.no'), cancel);
    for (const one of [yes, no]) one.disabled = isWorking;
    return [
      head,
      el('p', {}, t('backup.saved_at', { date: dateOf(about.saved), version: about.version })),
      contentsOf(about),
      el('p', {}, t('backup.replaces')),
      wayBackAfter(about.no_way_back),
      row(yes, no),
      wordAt('question'),
    ];
  }
  function beginning() {
    const saveIt = keyed('save', button(t('backup.save'), save, 'plain main'));
    const chooseIt = keyed('choose', button(t('backup.choose'), choose));
    const undoIt = keyed('undo', careful(t('backup.undo'), t('backup.undo_sure'), undo));
    for (const one of [saveIt, chooseIt, undoIt]) one.disabled = isWorking;
    const wayBack = () => [note('backup.undo_what', { date: dateOf(before.saved) }), row(undoIt)];
    return [
      el('p', { className: 'lead' }, t('backup.what')),
      page.state()?.home_assistant ? note('backup.home_assistant') : null,
      el('h3', {}, t('backup.save_title')),
      row(saveIt),
      wordAt('save'),
      note('backup.not_in_it'),
      note('backup.private'),
      el('h3', {}, t('backup.restore_title')),
      row(chooseIt),
      wordAt('choose'),
      note('backup.asks_first'),
      ...(before ? wayBack() : []),
    ];
  }
  const content = el('div', { className: 'backup' });
  const draw = () => rebuild(content, () => (chosen ? question(chosen) : beginning()));

  draw();
  box.append(content);
  connection.backup.before().then(
    found => {
      before = found;
      if (!isClosed && !isWorking) draw();
    },
    () => {}, // then there is just no way back to be offered
  );
  return () => {
    isClosed = true;
  };
}
