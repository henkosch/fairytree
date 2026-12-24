/* The strings on the tree, and those that the search finds. */
import { button as plain, el, nameInput } from '../../ui/dom.js';
import { t } from '../../ui/i18n.js';
import { treeName } from '../../ui/names.js';
import { keyed, removing } from '../../ui/rebuild.js';
import { UNKNOWN_LEDS, addLights, hasLights, hasString, isReal } from './answers.js';
import { byGuess, byHand } from './by-hand.js';
import { ledsInput, openField, said, stepList, wholeNumber } from './fields.js';
import { tintOf } from './wires.js';

export const nameFor = n => t('ui.string_n', { n });
const button = (key, onclick, className) => plain(t(key), onclick, className);
const note = text => el('p', { className: 'note' }, text);
const remark = text => el('span', { className: 'note' }, text);
const facts = (...parts) => remark(parts.filter(Boolean).join(' · '));
const countOf = ({ leds }) => (leds ? t('setup.leds_n', { n: leds }) : null);
/** These have a place of their own on the page, or are nobody's business. */
const HAVE_THEIR_PLACE = ['address', 'id', 'leds'];
const details = (key, ...children) => el('details', {}, el('summary', {}, t(key)), ...children);

/** `requests` is connection.setup. `panel` is the setup:
 * { answers(), draw(), changed(), preview(), complain(text, at), troubleAt(i), isOpen(), trees() }. */
export function openLights({ requests, drivers, panel }) {
  let found = null; // what the last search has found, or null
  let isSearching = false;
  let isPortTaken = false; // another program on that computer gets the answers
  const hand = byHand({ drivers, add, isKnown: lights => hasString(panel.answers(), lights), ask });
  const guess = byGuess({ add });
  // As they were drawn last.
  let helpBox = null;
  let handBox = null;
  const driverOf = id => drivers.find(one => one.id === id);
  const nameOfTree = id => (panel.trees() ? treeName(panel.trees(), id) : '');

  async function search() {
    isSearching = true;
    panel.draw();
    try {
      ({ found, port_taken: isPortTaken } = await requests.search());
      panel.complain('');
    } catch (e) {
      found = null;
      panel.complain(t('setup.no_answer'));
    }
    isSearching = false;
    if (!panel.isOpen()) return;
    if (found && !found.length && !isPortTaken) helpBox.open = true;
    panel.draw();
  }
  /** What lights at an address say about themselves; null if they are silent, `isNowhere` if there can be no such
   * address. */
  async function ask({ driver, address }) {
    try {
      const answer = await requests.search(address);
      return answer.found.find(one => one.driver === driver) ?? null;
    } catch (e) {
      return e.reason === 'address' ? { isNowhere: true } : null;
    }
  }
  /** `isSilent`: they did not answer, but their owner knows that they are there. */
  function add(lights, { isSilent = false } = {}) {
    if (!panel.isOpen()) return;
    const { strings } = panel.answers();
    addLights(panel.answers(), lights, nameFor);
    panel.complain(isSilent ? t('setup.silent', { address: lights.address }) : '', strings.length - 1);
    helpBox.open = handBox.open = false;
    panel.changed();
    // It joins the list further up, which a phone does not show at the time.
    handBox.closest('section').querySelector('.setup-list').lastElementChild.scrollIntoView({ block: 'nearest' });
  }
  async function blink(string) {
    let text = '';
    try {
      await requests.blink({ ...string, leds: string.leds || UNKNOWN_LEDS });
    } catch (e) {
      text = t(e.refused ? 'setup.no_blink' : 'setup.no_answer');
    }
    if (!panel.isOpen()) return;
    panel.complain(text, panel.answers().strings.indexOf(string));
    panel.draw();
  }

  // ------------------------------------------------------------------ a string
  function kindOf({ kind, driver }) {
    if (kind) return kind;
    return driver === 'simulated' ? t('setup.simulated_kind') : said(driverOf(driver)?.name) || driver;
  }
  /** In the colour that its light has on the 3D tree. */
  function dot(i) {
    const mark = el('i', { className: 'setup-dot' });
    mark.style.background = `rgb(${tintOf(i).join()})`;
    mark.setAttribute('aria-hidden', 'true');
    return mark;
  }
  function nameField(string, i) {
    const input = keyed(`name${i}`, nameInput(string.name));
    input.addEventListener('input', () => {
      string.name = input.value;
    });
    // A measured tree does not show the wires, so there are no colours to know them by.
    const label = el('span', {}, panel.answers().keep ? null : dot(i), t('setup.name'));
    return el('label', { className: 'setup-field' }, label, input);
  }
  function ledsField(string, i) {
    const input = keyed(`leds${i}`, ledsInput({ inputMode: 'numeric', value: string.leds || '' }));
    input.oninput = () => {
      string.leds = wholeNumber(input);
      panel.preview();
    };
    return el('label', { className: 'setup-field' + (panel.troubleAt(i) ? ' bad' : '') }, t('setup.leds'), input);
  }
  /** What else its driver can be told, closed until somebody needs it. */
  function moreSettings(string, i) {
    const others = (driverOf(string.driver)?.settings ?? []).filter(({ key }) => !HAVE_THEIR_PLACE.includes(key));
    if (!others.length) return null;
    const fields = others.map(setting => {
      const { key } = setting;
      const changed = value => {
        if (value === null) delete string[key];
        else string[key] = value;
      };
      return openField(setting, { key: `${key}${i}`, value: string[key], changed }).element;
    });
    const summary = el('summary', {}, t('setup.more_of', { name: string.name }));
    const isWrong = !!panel.troubleAt(i);
    return el('details', { open: isWrong }, summary, ...fields);
  }
  function stringButtons(string, i) {
    const { strings } = panel.answers();
    function moveUp() {
      strings.splice(i - 1, 0, ...strings.splice(i, 1));
      panel.changed();
    }
    function remove() {
      strings.splice(i, 1);
      panel.complain('');
      panel.changed();
    }
    const light = isReal(string)
      ? keyed(
          `blink${i}`,
          button('setup.blink', () => blink(string)),
        )
      : null;
    const up = i ? keyed(`up${i}`, button('setup.up', moveUp)) : null;
    return el('div', { className: 'row' }, light, up, removing(`remove${i}`, button('setup.remove', remove)));
  }
  function stringRow(string, i) {
    const { tree } = string;
    const isUnmeasured = panel.answers().keep && string.guessed;
    // The lights usually say how many LEDs they have. If not, only their owner knows.
    string.asked ??= !string.leds;
    return el(
      'li',
      {},
      nameField(string, i),
      facts(kindOf(string), countOf(string), string.address),
      string.asked ? ledsField(string, i) : null,
      tree ? remark(t('setup.moves', { name: nameOfTree(tree) })) : null,
      isUnmeasured ? remark(t('setup.not_measured')) : null,
      driverOf(string.driver)?.silent ? remark(t('setup.never_answers')) : null,
      moreSettings(string, i),
      panel.troubleAt(i),
      stringButtons(string, i),
    );
  }
  function foundRow(lights) {
    const { tree, name } = lights;
    const take = button(tree ? 'setup.move' : 'setup.add', () => add(lights), tree ? 'plain' : 'plain main');
    return el(
      'li',
      {},
      el('b', {}, name),
      facts(countOf(lights), lights.address),
      tree ? remark(t('setup.on_tree', { name: nameOfTree(tree) })) : null,
      el(
        'div',
        { className: 'row' },
        take,
        button('setup.blink', () => blink(lights)),
      ),
    );
  }

  // -------------------------------------------------------------------- the search
  /** What came out of it; `more` are the lights that are not on the tree. */
  function resultOf(more) {
    if (isSearching) return 'setup.searching_note';
    if (isPortTaken) return 'setup.port_taken';
    if (!found) return null;
    if (!found.length && !panel.answers().strings.some(isReal)) return 'setup.nothing';
    return more.length ? 'setup.found' : 'setup.no_more';
  }
  function searchButton(isMain) {
    const again = found ? 'setup.search_again' : 'setup.search';
    const act = () => {
      if (!isSearching) search();
    };
    const control = button(isSearching ? 'setup.searching' : again, act, isMain ? 'plain main' : 'plain');
    // Not really disabled: whoever pressed it has the focus there, and would lose it.
    if (isSearching) control.setAttribute('aria-disabled', 'true');
    return keyed('search', control);
  }
  function help() {
    // Those that never answer cannot be found at all: their steps are where they are added.
    const steps = drivers
      .filter(driver => !driver.silent && Object.keys(driver.help ?? {}).length)
      .map(driver => el('details', { className: 'setup-kind' }, el('summary', {}, said(driver.name)), stepList(driver.help)));
    return details('setup.help', ...steps, note(t('setup.help_network')));
  }
  function about({ strings, had, keep }) {
    if (!strings.length) return t(had ? 'setup.lights_gone' : 'setup.lights_none');
    return keep ? t('setup.lights_note') : `${t('setup.lights_note')} ${t('setup.lights_dots')}`;
  }
  return {
    search,
    draw() {
      const answers = panel.answers();
      const { strings } = answers;
      const more = found?.filter(lights => !hasLights(answers, lights)) ?? [];
      const result = resultOf(more);
      const canBlink = more.length > 0 || strings.some(isReal);
      helpBox = help();
      handBox = details('setup.by_hand', hand);
      return [
        note(about(answers)),
        el('ul', { className: 'setup-list' }, ...strings.map(stringRow)),
        el('h4', {}, t('setup.real')),
        note(t('setup.real_note')),
        el('div', { className: 'row' }, searchButton(!strings.length && !more.length)),
        result ? note(t(result)) : null,
        el('ul', { className: 'setup-list' }, ...more.map(foundRow)),
        canBlink ? note(t('setup.blink_note')) : null,
        helpBox,
        handBox,
        details('setup.simulated', guess),
      ];
    },
  };
}
