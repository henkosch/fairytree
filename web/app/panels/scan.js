/* Measuring the tree with a phone: the pattern, the videos, and the map they
 * give, shown on the 3D tree while it gets better. Without a phone: by hand.
 */
import { addStyles, button as plain, careful, el } from '../dom.js';
import { byHand } from './scan/by_hand.js';

export const title = 'scan.title';
export const oneTree = true;
export const ownTree = true;

const VIDEO = {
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
const REFUSED = {
  empty: 'scan.video_empty',
  no_video: 'scan.video_no_video',
  too_large: 'scan.too_large',
  too_many: 'scan.too_many',
  no_space: 'scan.no_space',
};
const NEXT = {
  front: 'scan.next_front',
  left: 'scan.next_left',
  right: 'scan.next_right',
  between: 'scan.next_between',
  enough: 'scan.next_enough',
};
const FFMPEG = { win32: 'winget install ffmpeg', darwin: 'brew install ffmpeg', linux: 'sudo apt install ffmpeg' };

/** How often each LED was seen, as colours on the 3D tree: faint, for they all burn at once. */
const TINTS = [
  [95, 0, 8],
  [80, 36, 0],
  [8, 70, 18],
];
function seenColours(seen, sizes) {
  const pictures = [];
  let at = 0;
  for (const size of sizes) pictures.push(seen.slice(at, (at += size)).map(n => TINTS[Math.min(2, n)]));
  return { id: 'scan-seen', defaults: {}, leds: sizes, colors: (t, p) => pictures[p.string - 1] };
}

/** The videos on their way, by the tree they are for. They go on when somebody goes to another place meanwhile. */
const ways = {}; // tree -> { files: file -> { part, waiting }, wrong, tell }

export function open(box, { connection, view, page, t }) {
  const scan = connection.scan;
  const button = (key, onclick, className) => plain(t(key), onclick, className);
  const style = addStyles(new URL('./scan/scan.css', import.meta.url).href);

  let state = null;
  let closed = false;
  let timer = 0;
  let said = '';
  const sending = (ways[page.state()?.tree ?? ''] ??= { files: new Map(), wrong: [], tell: null });
  sending.tell = sent => (sent ? poll() : draw());
  const problem = e => {
    said = t(REFUSED[e?.word] || 'scan.no_answer');
    draw();
  };

  // ------------------------------------------------- what the 3D tree shows
  // Our own picture on it, over whatever the page plays; and the last map it was of.
  let called = 'scan.map_picture';
  let shownMap = null;
  const lent = {
    name: () => t(called),
    left: () => {
      page.picture.putOwnUp();
      draw();
    },
  };
  const showing = () => page.screen.isLentTo(lent);
  function paint(effect, name) {
    called = name;
    page.screen.borrow(lent);
    view.play(effect, {}, { at: view.seconds(), blend: 0.3 });
  }
  function backToOwn() {
    if (showing()) page.screen.giveBack();
    else {
      page.picture.putOwnUp();
      draw();
    }
  }
  /** A new map shows by itself, once. */
  async function showMap(again) {
    if (!state.map || closeHand || (state.map.id === shownMap && !again)) return;
    const wanted = (shownMap = state.map.id);
    let map;
    try {
      map = await scan.map();
    } catch (e) {
      shownMap = null;
      draw();
      return;
    }
    if (closed || shownMap !== wanted) return;
    const { layout, seen } = map;
    view.setLayout(layout);
    paint(
      seenColours(
        seen,
        layout.strings.map(s => s.points.length),
      ),
      'scan.map_picture',
    );
    draw();
  }

  // ------------------------------------------------------- asking the server
  async function poll() {
    clearTimeout(timer);
    if (closed) return;
    try {
      if (!document.hidden) {
        state = await scan.state();
        if (state.map && !state.map.used) showMap();
      }
      if (said === t('scan.no_answer')) said = '';
    } catch (e) {
      said = t('scan.no_answer');
    }
    if (closed) return;
    draw();
    const busy =
      sending.files.size ||
      state?.solving !== null ||
      state?.videos.some(v => ['waiting', 'reading'].includes(v.state));
    timer = setTimeout(poll, busy ? 1000 : 3000);
  }
  async function change(what, body) {
    onTree(false);
    try {
      state = await scan.change(what, body);
      said = '';
      draw();
      return true;
    } catch (e) {
      problem(e);
      return false;
    }
  }
  document.addEventListener('visibilitychange', poll);

  async function add(chosen) {
    const { files } = sending;
    const runs = files.size > 0;
    said = '';
    sending.wrong = [];
    for (const file of chosen) files.set(file, { part: 0, waiting: false });
    draw();
    if (runs) return;
    for (const [file, own] of files) {
      // one after the other: a phone's Wi-Fi is slow enough for one
      try {
        if (!file.size) throw Object.assign(new Error(), { word: 'empty' });
        if (file.type && !file.type.startsWith('video/')) throw Object.assign(new Error(), { word: 'no_video' });
        await scan.send(file, (part, waiting) => {
          Object.assign(own, { part, waiting });
          sending.tell?.();
        });
      } catch (e) {
        sending.wrong.push([file.name, REFUSED[e.word] || 'scan.not_sent']);
      }
      files.delete(file);
      await sending.tell?.(true);
    }
  }

  // ---------------------------------------------------------------- the panel
  const part = key => {
    const body = el('div');
    return Object.assign(el('section', {}, el('h3', {}, t(key)), body), { body });
  };
  const missing = el('div', { className: 'scan-warning', hidden: true });
  const trouble = el('p', { className: 'scan-warning', hidden: true });
  trouble.setAttribute('role', 'status');
  const pattern = part('scan.pattern_title');
  const film = part('scan.film_title');
  const map = part('scan.map_title');

  let dim = false;
  const patternButton = button('scan.pattern_start', () => change('pattern', { on: !state.pattern, dim }));
  const patternNote = el('p', { className: 'note' });
  const dimmer = el('input', {
    type: 'checkbox',
    onchange: () => {
      dim = dimmer.checked;
      if (state.pattern) change('pattern', { on: true, dim });
    },
  });
  const flashes = el('p', { className: 'scan-warning' }, t('scan.flashes'));
  pattern.body.append(
    el('div', { className: 'row' }, patternButton, el('label', { className: 'scan-check' }, dimmer, t('scan.dim'))),
    patternNote,
    flashes,
  );

  const picker = el('input', {
    type: 'file',
    accept: 'video/*',
    multiple: true,
    className: 'unseen',
    onchange: () => {
      const files = [...picker.files];
      picker.value = '';
      if (files.length) add(files);
    },
  });
  const advice = el('p', { className: 'scan-advice' });
  const videos = el('ul', { className: 'scan-videos' });
  const startOver = careful(t('scan.start_over'), t('scan.start_over_sure'), async () => {
    if (await change('remove', { all: true })) backToOwn();
  });
  const picture = el('img', {
    className: 'scan-where',
    src: new URL('./scan/where.svg', import.meta.url).href,
    alt: t('scan.where_picture'),
  });
  film.body.append(
    picture,
    el(
      'ul',
      { className: 'note scan-tips' },
      ...['scan.tip_all', 'scan.tip_still', 'scan.tip_time'].map(k => el('li', {}, t(k))),
    ),
    advice,
    el('label', { className: 'plain scan-pick' }, picker, t('scan.add')),
    videos,
    startOver,
  );

  const mapNote = el('p', { className: 'note' });
  const poor = el('p', { className: 'scan-warning' }, t('scan.poor'));
  const unsolved = el('p', { className: 'scan-warning' });
  const legend = el('ul', { className: 'scan-legend' });
  const mirror = el('div', { className: 'scan-warning', hidden: true });
  /** It worked: that is worth a word, for the tree goes on as before. */
  const placed = el('p', { className: 'scan-done', role: 'status', hidden: true });
  function onTree(on, isByHand = false) {
    placed.hidden = !on;
    placed.textContent = on ? t(isByHand ? 'scan.done_by_hand' : 'scan.done') : '';
    if (on) placed.scrollIntoView({ block: 'nearest' });
  }
  const useIt = button(
    'scan.use',
    async () => {
      if (await change('use')) {
        backToOwn();
        onTree(true);
      }
    },
    'plain scan-main',
  );
  const look = button('scan.look', () => (showing() ? backToOwn() : showMap(true)));
  const back = button('scan.back', async () => {
    if (await change('back')) {
      backToOwn();
      onTree(true);
    }
  });
  mirror.append(
    el('p', {}, t('scan.mirror')),
    el(
      'div',
      { className: 'row' },
      // In front, from the first light on: to the left is clockwise seen from above.
      button('scan.mirror_left', () => settle(true)),
      button('scan.mirror_right', () => settle(false)),
    ),
  );
  // A wrong tap can be taken back.
  const direction = el('span', { className: 'note' });
  const told = el(
    'div',
    { className: 'row scan-told' },
    direction,
    button('scan.mirror_undo', () => settle(!state.map.clockwise)),
  );
  const settle = async clockwise => {
    if (await change('settle', { clockwise })) showMap();
  };
  map.body.append(unsolved, mapNote, poor, legend, mirror, told, el('div', { className: 'row' }, useIt, look, back));

  let closeHand = null;
  const hand = el('details', {}, el('summary', {}, t('scan.hand_title')));
  const handBox = el('div');
  hand.append(handBox);
  hand.ontoggle = () => {
    // Closed without "Done" or "Stop": the one light goes out, too.
    if (closeHand) {
      closeHand();
      closeHand = null;
      scan.change('pattern', { on: false }).catch(() => {});
      if (showing()) backToOwn();
    }
    if (hand.open && state)
      closeHand = byHand(handBox, {
        leds: state.leds,
        wound: state.wound,
        change,
        t,
        button,
        show(layout, effect) {
          if (layout) view.setLayout(layout);
          paint(effect, 'scan.hand_picture');
        },
        async done(used) {
          closeHand();
          closeHand = null;
          hand.open = false;
          if (!used) await change('pattern', { on: false });
          backToOwn();
          onTree(used, true);
        },
      });
  };
  box.append(el('p', { className: 'note' }, t('scan.intro')), missing, trouble, placed, pattern, film, map, hand);

  const percent = v => Math.round(100 * v).toLocaleString(document.documentElement.lang) + '%';
  function row(name, text, done, act, bad) {
    const bar = done === null ? null : Object.assign(el('progress', { max: 1, value: done }), { ariaLabel: name });
    return el(
      'li',
      {},
      el('div', {}, el('b', {}, name), el('span', { className: bad ? 'bad' : 'note' }, text), ...(bar ? [bar] : [])),
      ...(act ? [act] : []),
    );
  }
  function aboutMap({ map: made, solving, unsolved: failed }) {
    if (solving !== null) return t(made ? 'scan.solving_again' : 'scan.solving', { part: percent(solving) });
    if (!made) return t('scan.no_map');
    if (failed) return t('scan.earlier');
    return t(made.used ? 'scan.in_use' : 'scan.ready');
  }
  function draw() {
    if (closed) return;
    trouble.textContent = [said, ...sending.wrong.map(([name, key]) => `${name}: ${t(key)}`)].filter(Boolean).join(' ');
    trouble.hidden = !trouble.textContent;
    for (const b of box.querySelectorAll('section button')) b.disabled = !state;
    if (!state) return;
    missing.hidden = state.ffmpeg !== false;
    if (!missing.hidden)
      missing.replaceChildren(
        el('p', {}, t('scan.no_ffmpeg')),
        el('code', {}, FFMPEG[state.system] || FFMPEG.linux),
        el('p', {}, t('scan.no_ffmpeg_after')),
      );

    patternButton.textContent = t(state.pattern ? 'scan.pattern_stop' : 'scan.pattern_start');
    patternButton.classList.toggle('scan-main', !state.pattern && !state.videos.length);
    patternNote.textContent = state.pattern
      ? t('scan.pattern_runs', { s: Math.ceil(state.cycle_s) })
      : t('scan.pattern_note');
    flashes.hidden = page.state()?.flashing !== false;
    advice.textContent = t(NEXT[state.next]);
    advice.hidden = !!state.map?.poor; // more videos do not help then
    startOver.hidden = !state.videos.length;

    const total = state.leds.reduce((a, n) => a + n, 0);
    const onTheirWay = [...sending.files].map(([file, { part: p, waiting }]) =>
      row(file.name, t(waiting ? 'scan.waits' : 'scan.sending', { part: percent(p) }), p, null),
    );
    const names = new Set([...sending.files.keys()].map(f => f.name + f.size));
    videos.replaceChildren(
      ...state.videos
        .filter(v => v.state !== 'sending' || !names.has(v.name + v.size))
        .map((v, i) => {
          const text = {
            sending: () => t('scan.half', { part: percent(v.have / v.size) }),
            waiting: () => t(state.ffmpeg === false ? 'scan.waits_ffmpeg' : 'scan.queued'),
            reading: () => t('scan.reading'),
            failed: () => t(VIDEO[v.problem] || VIDEO.failed),
            ready: () =>
              [t('scan.read', { n: v.read, all: total }), v.problem ? t(VIDEO[v.problem] || VIDEO.failed) : ''].join(
                ' ',
              ),
          }[v.state]();
          const remove = button('scan.remove', () => change('remove', { id: v.id }), 'plain scan-small');
          remove.setAttribute('aria-label', t('scan.remove_this', { name: v.name }));
          return row(
            t('scan.video_n', { n: i + 1 }),
            text,
            v.state === 'reading' ? v.progress : null,
            remove,
            v.state === 'failed' || !!v.problem,
          );
        }),
      ...onTheirWay,
    );

    const { map: m } = state;
    map.hidden = !m && state.solving === null && !state.before && !state.unsolved;
    unsolved.hidden = !state.unsolved || state.solving !== null;
    unsolved.textContent = t(state.unsolved === 'few' ? 'scan.unsolved_few' : 'scan.unsolved_failed');
    mapNote.textContent = aboutMap(state);
    legend.hidden = !m;
    if (m)
      legend.replaceChildren(
        ...[
          ['well', 'scan.well'],
          ['once', 'scan.once'],
          ['guessed', 'scan.guessed'],
        ].map(([k, key]) => el('li', { className: 'scan-' + k }, t(key, { n: m[k] }))),
      );
    poor.hidden = !m?.poor;
    mapNote.hidden =
      ((!!m?.poor && !state.unsolved) || (!m && (!!state.unsolved || !placed.hidden))) && state.solving === null;
    useIt.classList.toggle('scan-main', !m?.poor);
    mirror.hidden = m?.mirror !== 'ask' || m.used;
    told.hidden = m?.mirror !== 'told';
    direction.textContent = t(m?.clockwise ? 'scan.told_left' : 'scan.told_right');
    useIt.hidden = !m || m.used || !mirror.hidden;
    useIt.disabled = !m || m.old;
    look.hidden = !m;
    look.textContent = t(showing() ? 'scan.look_away' : 'scan.look');
    back.hidden = !state.before;
  }
  draw();
  poll();

  return () => {
    closed = true;
    sending.tell = null;
    clearTimeout(timer);
    document.removeEventListener('visibilitychange', poll);
    // The one white light is only for marking; the blinking pattern stays on for filming.
    if (closeHand) {
      closeHand();
      scan.change('pattern', { on: false }).catch(() => {});
    }
    if (showing()) page.screen.giveBack();
    style.remove();
  };
}
