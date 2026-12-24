/* Setting up the lights: find them, name them and put them in order, and say
 * how they are wound, with the 3D tree following every answer. Nothing changes
 * on the real tree before "Done"; only a string that is asked to blinks. With
 * several trees this one is named here, too; that counts at once.
 */
import { copyOf } from '../../../shared/tree-choice.js';
import { addStyles, button as plain, el, nameInput } from '../../ui/dom.js';
import { treeName } from '../../ui/names.js';
import { keyed, rebuild } from '../../ui/rebuild.js';
import { answersFrom, isReal, isSaved, noteRefused, placed, toSave } from './answers.js';
import { labelOf } from './fields.js';
import { nameFor, openLights } from './lights.js';
import { openMaps } from './maps.js';
import { openWinding } from './winding.js';
import { openWires } from './wires.js';

export const title = 'setup.title';
export const oneTree = true;
export const ownTree = true;
export const saysWhich = true; // it has a field with the tree's name

/** What the server or a driver did not like about a string: the setting, and the text for it. */
const WRONG = {
  address: 'setup.wrong_address',
  leds: 'setup.wrong_leds',
  twice: 'setup.twice',
  overlaps: 'setup.overlaps',
  elsewhere: 'setup.elsewhere',
};

/** What was answered so far outlives the panel, until it is saved: tree -> its answers. */
const kept = {};

export function open(box, { connection, view, page, t }) {
  const button = (key, onclick, className) => plain(t(key), onclick, className);
  const note = key => el('p', { className: 'note' }, t(key));
  const section = (key, ...children) => el('section', {}, el('h3', {}, t(key)), ...children);
  const style = addStyles(new URL('./setup.css', import.meta.url).href);
  const tree = page.state()?.tree ?? '1';
  const trees = () => page.state()?.trees;
  const wires = openWires({ view, page });
  let answers = kept[tree] ?? null;
  // The parts of the panel, as soon as the server has answered.
  let lights = null;
  let winding = null;
  let drivers = []; // as the server tells of them
  let isOpen = true;
  let isSaving = false;
  let isDone = false; // saved, and the strings play
  let saved = null; // what is on the tree then
  let isPlaced = false; // and some of it is where the lights' own app says
  const maps = openMaps({ requests: connection.setup, draw: () => isOpen && draw(), taken: mapsTaken });

  // ------------------------------------------------------------------ what went wrong
  /** Where it is said: at the string with that number, or at the 'top' or the 'end' of the panel. */
  let trouble = { text: '', at: 'end' };
  const warning = el('p', { className: 'setup-warning', hidden: true });
  warning.setAttribute('role', 'status');
  function complain(text, at = 'end') {
    trouble = { text, at };
    warning.textContent = text;
    warning.hidden = !text;
  }
  /** The warning if it belongs there, else null. */
  function troubleAt(place) {
    const isGone = typeof trouble.at === 'number' && !answers.strings[trouble.at];
    return trouble.text && place === (isGone ? 'end' : trouble.at) ? warning : null;
  }
  /** Goes to where it can be put right. */
  function showTrouble() {
    draw();
    const row = warning.closest('li');
    (row ?? warning).scrollIntoView({ block: 'start' });
    row?.querySelector('.bad input')?.focus({ preventScroll: true });
  }

  // -------------------------------------------------------------------- drawing it
  function preview() {
    if (isOpen) wires.show(answers);
  }
  /** Something was answered. */
  function changed() {
    draw();
    preview();
  }
  const panel = { answers: () => answers, draw, preview, changed, complain, troubleAt, trees, isOpen: () => isOpen };

  /** The name of this tree, if there are several. Made once, so nothing typed gets lost. */
  let treeField = null;
  function makeTreeField() {
    const input = keyed('tree', nameInput(treeName(trees(), tree)));
    input.onchange = async () => {
      if (!input.value.trim()) return;
      try {
        await connection.setup.saveTree({ id: tree, name: input.value });
      } catch (e) {
        complain(t('setup.no_answer'));
        if (isOpen) draw();
      }
    };
    return el('label', { className: 'setup-field' }, t('setup.tree_name'), input);
  }
  /** A measured layout is only given up if its owner says so. */
  function measured() {
    function windAgain() {
      answers.keep = false;
      answers.anew = true;
      changed();
    }
    return [note('setup.measured'), el('div', { className: 'row' }, button('setup.wind_again', windAgain))];
  }
  function wound() {
    const picture = keyed(
      'picture',
      button('tree.title', () => page.going.open('tree')),
    );
    const questions = answers.keep ? measured() : winding.draw();
    const known = isSaved(answers) ? maps.draw(answers) : [];
    const more = [note('setup.only_picture'), el('div', { className: 'row' }, picture)];
    // Whoever has measured the tree reads that first.
    const parts = answers.keep ? [...questions, ...known] : [...known, ...questions];
    return section('setup.wound', ...parts, ...more);
  }
  function end() {
    const done = button(isSaving ? 'setup.saving' : 'setup.done', save, 'plain main');
    done.disabled = isSaving;
    return el('div', { className: 'setup-end' }, note('setup.done_note'), done);
  }
  function draw() {
    if (isDone) return drawDone();
    const { strings, had } = answers;
    const hasStrings = strings.length > 0;
    const isNew = !had && !page.state()?.look;
    if (trees()) treeField ??= makeTreeField();
    rebuild(box, () => [
      treeField,
      section('setup.lights', troubleAt('top'), ...lights.draw()),
      hasStrings && isNew ? winding.drawSamples() : null,
      hasStrings ? wound() : null,
      troubleAt('end'),
      hasStrings || had ? end() : null,
    ]);
  }

  // -------------------------------------------------------------------- saving it
  async function save() {
    const unknown = answers.strings.findIndex(string => !string.leds);
    if (unknown >= 0) {
      complain(t('setup.leds_missing'), unknown);
      return showTrouble();
    }
    isSaving = true;
    complain('');
    draw();
    let now;
    try {
      now = await connection.setup.save(toSave(answers));
      if (answers.sample) await connection.setup.saveLook(copyOf(answers.sample.treeChoice).look);
    } catch (e) {
      isSaving = false;
      if (isOpen) refused(e.answer);
      return;
    }
    const hasLights = answers.strings.some(isReal);
    const isExact = now.measured && !now.unmeasured.length;
    answers = null;
    saved = answersFrom(now, nameFor);
    wires.stop();
    if (!wires.isShown()) page.picture.putOwnUp(); // else it goes up when the picture is given back
    if (!isOpen) return;
    if (!hasLights || isExact || !connection.can.scan) return page.going.up();
    wires.giveBack();
    isDone = true;
    draw();
    box.scrollIntoView({ block: 'end' });
    box.querySelector('.main').focus({ preventScroll: true });
    if ((await maps.look()) && isOpen) draw();
  }
  /** Its text for a string: for what only its driver knows, the name of that setting. */
  function wrongText({ driver }, key, other) {
    if (key === 'overlaps' && other) return t('setup.overlaps_there', { name: treeName(trees(), other) });
    if (WRONG[key]) return t(WRONG[key]);
    const setting = drivers.find(one => one.id === driver)?.settings.find(one => one.key === key);
    return setting ? t('setup.wrong_setting', { name: labelOf(setting) }) : t('setup.wrong');
  }
  /** What the server does not like about it (POST api/setup), or nothing if it did not answer. */
  function refused({ string, key, now, tree: other, error } = {}) {
    const one = answers.strings[string];
    if (now) {
      answers = answersFrom(now, nameFor);
      complain(t('setup.changed'), 'top');
    } else if (one) {
      noteRefused(one, { key, tree: other });
      complain(wrongText(one, key, other), string);
    } else complain(t(error === 'not saved' ? 'ui.not_saved' : 'setup.no_answer'));
    showTrouble();
  }
  /** The strings play now, but only roughly in their places. Their own app may know more, and a phone tells the rest. */
  function drawDone() {
    const known = isPlaced ? [note('setup.maps_done')] : maps.draw(saved);
    const now = button('setup.scan_now', () => page.going.open('scan'), known.length ? 'plain' : 'plain main');
    const later = button('setup.scan_later', () => page.going.up());
    rebuild(box, () => [
      el('p', { className: 'lead' }, t('setup.plays')),
      ...known,
      note(isPlaced ? 'setup.maps_rest' : 'setup.scan_offer'),
      el('div', { className: 'row' }, now, later),
    ]);
  }
  /** Strings are where their own app says, which `now` tells. */
  function mapsTaken(now) {
    if (!isOpen) return;
    if (isDone && !now.unmeasured.length) return page.going.up();
    isPlaced = isDone;
    if (!isDone) {
      placed(answers, now);
      complain(t('setup.maps_done'), 'top');
      preview();
    }
    draw();
  }

  // -------------------------------------------------------------------- the start
  async function start() {
    let now;
    try {
      now = await connection.setup.get();
    } catch (e) {
      complain(t('setup.no_answer'));
      if (isOpen) box.append(warning);
      return;
    }
    if (!isOpen) return;
    // Answers from before count only as long as nobody else has changed anything.
    if (answers?.revision !== now.revision) answers = answersFrom(now, nameFor);
    drivers = now.drivers;
    lights = openLights({ requests: connection.setup, drivers, panel });
    winding = openWinding({ panel });
    changed();
    if (!answers.strings.length) lights.search();
    else if ((await maps.look()) && isOpen) draw();
  }
  start();
  return () => {
    isOpen = false;
    kept[tree] = answers;
    wires.giveBack();
    style.remove();
  };
}
