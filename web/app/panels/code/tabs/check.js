/* The page of the check: what `npm run check` measures, for the program that plays. */
import { button, el } from '../../../ui/dom.js';
import { current as language, t } from '../../../ui/i18n.js';
import { check } from '../checks.js';

/** `redraw()` draws this page anew; `seen()` is told that somebody has checked something. */
export function checkPage({ runner, redraw, seen }) {
  let results = null; // of the last check: [{ key, value, verdict }]
  let running = null; // its box, while it is measured
  let isRefused = false; // somebody wanted to check a text with a mistake
  let bar = null; // shows how far it is; made anew with the page

  /** What was measured does not hold for another text. */
  function reset() {
    if (!results && !running) return;
    running?.close();
    results = running = null;
    redraw();
  }
  async function start() {
    isRefused = runner.isBroken;
    // What plays is an older text then: its numbers would say nothing about this one.
    if (isRefused) return redraw();
    const { text, tuned, made } = runner.live;
    const box = (running = runner.tree.boxFor(text));
    results = null;
    redraw();
    seen();
    let found = null;
    try {
      await box.ready;
      found = await check(box, tuned, {
        night: made.mood === 'night',
        told: share => {
          bar.value = share;
        },
      });
    } catch (e) {
      if (running === box) runner.fail(e.problem ?? { message: e.message }, text, 0);
    }
    box.close();
    if (running !== box) return;
    running = null;
    results = found;
    redraw();
  }
  function resultRow({ key, value, verdict }) {
    const said =
      value === null
        ? t(`code.checks.${key}.${verdict}_short`)
        : t(`code.checks.${key}.value`, { n: value.toLocaleString(language()) });
    return el(
      'li',
      { className: verdict === 'good' ? '' : 'weak' },
      el('b', {}, t(`code.checks.${key}.name`)),
      el('span', {}, said),
      el('p', {}, t(`code.checks.${key}.${verdict}`)),
    );
  }
  function noteKey() {
    if (isRefused && runner.isBroken) return 'code.fix_first';
    return runner.live ? 'code.check_note' : 'code.run_first';
  }
  return {
    reset,
    draw() {
      bar = el('progress', { max: 1, value: 0, hidden: !running });
      bar.setAttribute('aria-label', t('code.checking'));
      const begin = button(t('code.check'), start, 'plain main');
      begin.disabled = !runner.live || !!running;
      return [
        el('p', { className: 'note' }, t(noteKey())),
        el('div', { className: 'row' }, begin),
        bar,
        results ? el('ul', { className: 'code-checks' }, ...results.map(resultRow)) : null,
      ];
    },
    close: () => running?.close(),
  };
}
