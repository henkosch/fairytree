/* Lights that know themselves where their LEDs are, because somebody measured them
 * with their maker's own app: here these positions can be taken over. It counts at
 * once, for the strings as they are saved. Positions that were measured here are
 * never replaced without asking.
 */
import { button as plain, el } from '../../ui/dom.js';
import { t } from '../../ui/i18n.js';
import { keyed } from '../../ui/rebuild.js';

const button = (key, onclick, className) => keyed(key, plain(t(key), onclick, className));
const note = text => el('p', { className: 'note' }, text);
const row = (...children) => el('div', { className: 'row' }, ...children);

/** `requests` is connection.setup, `draw()` draws the panel anew, and `taken(now)` is called when the positions
 * are taken over, with what the server says then. */
export function openMaps({ requests, draw, taken }) {
  let known = []; // the numbers of the strings that know it
  let flat = []; // and of those that were only seen from one side
  let isAsking = false; // whether what was measured here may be replaced
  let isTaking = false;
  let trouble = '';

  async function take(revision, anew) {
    isTaking = true;
    trouble = '';
    draw();
    try {
      const now = await requests.takeMaps({ revision, anew });
      isAsking = isTaking = false;
      taken(now);
    } catch (e) {
      isTaking = false;
      // Somebody has measured the tree since this was opened.
      isAsking = e.reason === 'measured';
      trouble = isAsking ? '' : t('setup.maps_failed');
      draw();
    }
  }
  function ask() {
    isAsking = true;
    draw();
  }
  function leave() {
    isAsking = false;
    draw();
  }
  function sure({ revision }) {
    const replace = button('setup.maps_replace', () => take(revision, true));
    return [note(t('setup.maps_sure')), row(replace, button('setup.maps_leave', leave))];
  }
  /** What there is to say about it, when it is new to this tree. */
  function news({ strings }) {
    const names = known.map(i => strings[i].name).join(', ');
    return known.length < strings.length ? t('setup.maps_known_some', { names }) : t('setup.maps_known');
  }

  return {
    /** Asks the lights. Resolves to whether there is something to be said about it. */
    async look() {
      try {
        ({ known, flat } = await requests.maps());
      } catch (e) {
        known = flat = []; // nobody will miss it
      }
      return known.length + flat.length > 0;
    },
    /** `answers` as of the panel, with nothing in them that is not saved yet. */
    draw(answers) {
      if (isTaking) return [note(t('setup.saving'))];
      const said = trouble ? [el('p', { className: 'setup-warning', role: 'status' }, trouble)] : [];
      if (!known.length) return flat.length && !answers.keep ? [note(t('setup.maps_flat'))] : said;
      const isMeasured = i => answers.keep && !answers.strings[i].guessed;
      if (isAsking) return [...said, ...sure(answers)];
      const isLoss = known.some(isMeasured);
      const act = () => (isLoss ? ask() : take(answers.revision, false));
      const control = button('setup.maps_take', act, isLoss ? 'plain' : 'plain main');
      // Who has measured the tree has decided already.
      if (known.every(isMeasured)) return [...said, row(control)];
      return [...said, note(news(answers)), row(control)];
    },
  };
}
