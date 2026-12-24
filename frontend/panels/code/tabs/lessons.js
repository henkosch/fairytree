/* The page of the tutorial: the row of steps, and what the open one is about. */
import { button, el, icon } from '../../../ui/dom.js';
import { has, t } from '../../../ui/i18n.js';
import { sentenceFor, signature } from '../cards.js';
import { ALL, LESSONS } from '../lists.js';
import { SOLUTIONS } from '../tasks.js';
import { isDone } from '../tutorial.js';
import { progress } from '../../../own/works.js';
import { wordsOf } from '../meaning.js';

/** 4, 5, 6, 9 as "4–6, 9". */
function ranges(numbers) {
  const runs = [];
  for (const n of numbers) {
    const last = runs.at(-1);
    if (last && n === last.to + 1) last.to = n;
    else runs.push({ from: n, to: n });
  }
  return runs.map(({ from, to }) => (from === to ? from : `${from}–${to}`)).join(', ');
}
/** What stands between ` and ` in a text is code. */
const withCode = text => text.split('`').map((part, k) => (k % 2 ? el('code', {}, part) : part));
const note = key => el('p', { className: 'note' }, t(key));
const row = (...buttons) => el('div', { className: 'row' }, ...buttons);

/** The lines that the solution brings, without those that were there before. */
function solutionOf(n) {
  const before = SOLUTIONS[n].map(([line]) => line);
  const newLines = SOLUTIONS[n].flatMap(([, after]) => after.split('\n')).filter(line => !before.includes(line));
  return newLines.map(line => line.trim()).join('\n');
}

export function lessonsPage({ writing, tutorial }) {
  function stepButton(n) {
    const isSolved = isDone(n);
    const tick = isSolved ? icon('check') : null;
    const step = el(
      'button',
      { type: 'button', className: isSolved ? 'done' : '', onclick: () => tutorial.show(n) },
      String(n),
      tick,
    );
    step.setAttribute('aria-label', t(isSolved ? 'code.step_solved' : 'code.step', { n }));
    if (n === writing.now?.lesson) step.setAttribute('aria-current', 'step');
    return step;
  }
  const steps = () =>
    el(
      'div',
      { className: 'code-steps', role: 'group' },
      ...Array.from({ length: LESSONS }, (_, k) => stepButton(k + 1)),
    );
  /** As long as something else is open. */
  function invitation() {
    const { step } = progress();
    return [
      note('code.intro'),
      note('code.to_lessons'),
      steps(),
      row(button(t('code.start_lesson', { n: step }), () => tutorial.show(step), 'plain main')),
    ];
  }

  function newLines({ lesson: n, fresh }) {
    const lines = ranges(fresh);
    if (!lines || !writing.isOriginal()) return null;
    return el('p', { className: 'code-marked' }, t(n === 1 ? 'code.this_line' : 'code.new_lines', { lines }));
  }
  function ring(isSolved) {
    const element = el(
      'span',
      { className: 'code-ring' + (isSolved ? ' done' : '') },
      isSolved ? icon('check') : null,
      el('b', {}, t('code.task')),
      el('span', { className: isSolved ? '' : 'unseen' }, t(isSolved ? 'code.solved' : 'code.not_solved')),
    );
    element.setAttribute('role', 'status');
    return element;
  }
  function wayBack({ own }) {
    if (!writing.isOriginal()) return button(t('code.original'), tutorial.toOriginal);
    return own ? button(t('code.own_version'), tutorial.toOwnVersion) : null;
  }
  function solution(n) {
    if (!tutorial.showsSolution || !SOLUTIONS[n]) return [];
    return [el('pre', {}, solutionOf(n)), row(button(t('code.solution_in'), tutorial.putSolution))];
  }
  function task(work) {
    const { lesson: n } = work;
    const isSolved = isDone(n);
    const { help, showsSolution } = tutorial;
    const toggle = SOLUTIONS[n]
      ? button(t(showsSolution ? 'code.solution_hide' : 'code.solution'), tutorial.toggleSolution)
      : null;
    return el(
      'div',
      { className: 'code-task' + (isSolved ? ' done' : '') },
      ring(isSolved),
      el('p', {}, ...withCode(t(`code.lessons.${n}.task`))),
      help ? el('p', { className: 'code-hint' }, ...withCode(t(`code.helps.${help.key}`, help.values))) : null,
      n === 1 ? note('code.tasks_note') : null,
      row(toggle, wayBack(work)),
      ...solution(n),
    );
  }
  /** The words that were not explained before. */
  function newWords({ original, known }) {
    const words = wordsOf(original).filter(word => !known.includes(word));
    if (!words.length) return [];
    const nameOf = word => (Object.hasOwn(ALL, word) ? signature(word, t) : el('code', {}, word));
    const items = words.map(word => el('li', {}, nameOf(word), ' ', ...withCode(sentenceFor(word, t, has, true))));
    return [el('h4', {}, t('code.words_title')), el('ul', { className: 'code-words' }, ...items)];
  }
  function lesson(work) {
    const { lesson: n } = work;
    const back = button(t('code.before'), () => tutorial.show(n - 1));
    const next = button(t('code.next'), () => tutorial.show(n + 1), 'plain main');
    back.disabled = n === 1;
    next.disabled = n === LESSONS;
    const keep = writing.isOriginal() ? null : button(t('code.keep_lesson'), tutorial.keepAsOwn);
    return [
      steps(),
      n === 1 ? note('code.intro') : null,
      el('h3', { tabIndex: -1 }, `${n}. ${t(`code.lessons.${n}.title`)}`),
      newLines(work),
      el('p', {}, ...withCode(t(`code.lessons.${n}.text`))),
      task(work),
      ...newWords(work),
      row(back, next, keep),
    ];
  }
  return { draw: () => (writing.now?.lesson ? lesson(writing.now) : invitation()) };
}
