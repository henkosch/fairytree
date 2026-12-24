/* The second part: how to film, and the videos, those on their way too. */
import { careful, el } from '../../ui/dom.js';
import { t } from '../../ui/i18n.js';
import { button, part, percent } from './pieces.js';

const PROBLEMS = {
  no_video: 'scan.video_no_video',
  short: 'scan.video_short',
  no_lights: 'scan.video_no_lights',
  shaky: 'scan.video_shaky',
  bright_room: 'scan.video_bright_room',
  too_close: 'scan.video_too_close',
  too_far: 'scan.video_too_far',
  few: 'scan.video_few',
  too_bright: 'scan.video_too_bright',
  no_space: 'scan.no_space',
  other_lights: 'scan.video_other_lights',
  failed: 'scan.video_failed',
};
const problemText = problem => t(PROBLEMS[problem] || PROBLEMS.failed);
/** From where to film next. */
const NEXT = {
  front: 'scan.next_front',
  left: 'scan.next_left',
  right: 'scan.next_right',
  between: 'scan.next_between',
  enough: 'scan.next_enough',
};
const TIPS = ['scan.tip_all', 'scan.tip_still', 'scan.tip_time'];

/** What is said about a video of the state (docs/contracts/scan.md). */
function textOf(video, { ffmpeg, leds }) {
  switch (video.state) {
    case 'sending':
      return t('scan.half', { part: percent(video.have / video.size) });
    case 'waiting':
      return t(ffmpeg === false ? 'scan.waits_ffmpeg' : 'scan.queued');
    case 'reading':
      return t('scan.reading');
    case 'failed':
      return problemText(video.problem);
    default: {
      const all = leds.reduce((sum, count) => sum + count, 0);
      return [t('scan.read', { n: video.read, all }), video.problem ? problemText(video.problem) : ''].join(' ');
    }
  }
}
/** One line of the list. `done` is how far it is, 0 to 1, or null; `button` is null if there is nothing to do. */
function line({ name, text, done = null, isBad = false, button: control = null }) {
  const bar = done === null ? null : el('progress', { max: 1, value: done, ariaLabel: name });
  const said = el('span', { className: isBad ? 'bad' : 'note' }, text);
  return el('li', {}, el('div', {}, el('b', {}, name), said, bar), control);
}

/** `sending` as in sending.js. `add(files)` sends some, `remove(id)` deletes one and `removeAll()` all of them. */
export function openVideos({ sending, add, remove, removeAll }) {
  const { element, body } = part('scan.film_title');
  const picker = el('input', {
    type: 'file',
    accept: 'video/*',
    multiple: true,
    className: 'unseen',
    onchange() {
      const files = [...picker.files];
      picker.value = '';
      if (files.length) add(files);
    },
  });
  const advice = el('p', { className: 'scan-advice' });
  const list = el('ul', { className: 'scan-videos' });
  const startOver = careful(t('scan.start_over'), t('scan.start_over_sure'), removeAll);
  const where = new URL('./where.svg', import.meta.url).href;
  body.append(
    el('img', { className: 'scan-where', src: where, alt: t('scan.where_picture') }),
    el('ul', { className: 'note scan-tips' }, ...TIPS.map(key => el('li', {}, t(key)))),
    advice,
    el('label', { className: 'plain scan-pick' }, picker, t('scan.add')),
    list,
    startOver,
  );

  function lineOf(video, number, state) {
    const removeIt = button('scan.remove', () => remove(video.id), 'plain scan-small');
    removeIt.setAttribute('aria-label', t('scan.remove_this', { name: video.name }));
    return line({
      name: t('scan.video_n', { n: number }),
      text: textOf(video, state),
      done: video.state === 'reading' ? video.progress : null,
      isBad: video.state === 'failed' || !!video.problem,
      button: removeIt,
    });
  }
  const lineOnItsWay = ([file, { part: done, waiting }]) =>
    line({
      name: file.name,
      text: t(waiting ? 'scan.waits' : 'scan.sending', { part: percent(done) }),
      done,
    });
  return {
    element,
    draw(state) {
      advice.textContent = t(NEXT[state.next]);
      advice.hidden = !!state.map?.poor; // more videos do not help then
      startOver.hidden = !state.videos.length;
      // The server knows those on their way, too: each stands there once.
      const onTheirWay = new Set([...sending.files.keys()].map(file => file.name + file.size));
      const there = state.videos.filter(one => one.state !== 'sending' || !onTheirWay.has(one.name + one.size));
      list.replaceChildren(
        ...there.map((video, i) => lineOf(video, i + 1, state)),
        ...[...sending.files].map(lineOnItsWay),
      );
    },
  };
}
