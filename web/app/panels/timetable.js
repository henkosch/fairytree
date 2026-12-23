/* The timetable: what the tree shows, and from when. Each entry lasts until the
 * next one, so there are no ends to set and no gaps.
 */
import { el, button, careful, slider, toggle } from '../dom.js';
import { refill } from '../refill.js';
import { find, shows } from '../../shared/catalogue.js';
import { groupName, titleOf, treeName } from '../names.js';

export const title = 'timetable.title';
export const oneTree = true;

const EVERY_DAY = [1, 2, 3, 4, 5, 6, 7];
const WORKDAYS = [1, 2, 3, 4, 5];
const WEEKEND = [6, 7];
const OFTEN = [0, 3, 10, 30, 60];
/** To begin with: calm in the morning, the favourites in the evening, dim lights at night. */
const USUAL = [
  { days: EVERY_DAY, start: '07:00', play: { group: 'g-calm' }, every_min: 10, brightness: 70 },
  { days: EVERY_DAY, start: '16:00', play: { group: 'favourites' }, every_min: 3, brightness: 100 },
  { days: EVERY_DAY, start: '22:00', play: { group: 'g-night' }, every_min: 30, brightness: 40 },
];

/** An entry that somebody left without saving it, for going on: tree -> entry. */
const unfinished = {};

export function open(box, { connection, page, t, again }) {
  const tree = page.state()?.tree ?? '1';
  let edited = null;
  let before = ''; // the entry in the form: a copy, and how it was
  const change = slot => {
    edited = slot;
    before = JSON.stringify(slot);
    draw();
  };
  /** Out of the form: what was changed is not lost. */
  const putAside = () => {
    if (edited && JSON.stringify(edited) !== before) unfinished[tree] = edited;
    edited = null;
  };
  const up = () => {
    putAside();
    draw();
  };
  /** It was saved, removed or given up. */
  const done = () => {
    if (edited) {
      edited = null;
      page.going.up();
    } else draw();
  };
  const now = () => page.state()?.timetable;
  const groups = () => page.state()?.groups || [];
  const trouble = el('p', { className: 'note', role: 'status' });
  const send = changes =>
    connection.timetable(changes).then(
      () => {
        trouble.textContent = '';
        done();
      },
      () => {
        trouble.textContent = t('ui.not_saved');
      },
    );

  const weekday = (d, how) => new Date(2024, 0, d).toLocaleDateString(document.documentElement.lang, { weekday: how });
  const same = (a, b) => a.join() === b.join();
  function daysOf(days) {
    if (same(days, EVERY_DAY)) return t('timetable.every_day');
    if (same(days, WORKDAYS)) return t('timetable.workdays');
    if (same(days, WEEKEND)) return t('timetable.weekend');
    return days.map(day => weekday(day, 'short')).join(', ');
  }
  const percent = v => t('lights.percent', { n: v });
  const often = min => (min ? t('timetable.every', { n: min }) : t('timetable.one'));
  function what(play) {
    if (!play) return t('lights.dark');
    if (play.show) return find(play.show) ? titleOf(play.show) : t('groups.gone');
    const group = groups().find(g => g.id === play.group);
    return group ? groupName(group) : t('groups.gone');
  }

  function list({ on, slots, now: current }) {
    const add = button(t('timetable.add'), () =>
      change({ days: EVERY_DAY, start: '18:00', play: { group: 'favourites' }, every_min: 3, brightness: 100 }),
    );
    const aside = unfinished[tree]
      ? [
          el(
            'button',
            {
              type: 'button',
              className: 'item slot unfinished',
              onclick: () => {
                const slot = unfinished[tree];
                unfinished[tree] = null;
                before = '';
                edited = slots.some(s => s.id === slot.id) ? slot : { ...slot, id: undefined };
                draw();
              },
            },
            el('time', {}, unfinished[tree].start),
            el('b', {}, what(unfinished[tree].play)),
            el('span', {}, t('timetable.unfinished')),
          ),
        ]
      : [];
    if (!slots.length) {
      const favourites = groups()[0]?.shows.filter(id => find(id)).length > 1;
      const { trees = [] } = page.state();
      const copies = trees
        .filter(other => other.id !== tree && other.timetable)
        .map(({ id }) =>
          button(t('timetable.copy', { name: treeName(trees, id) }), () => send({ on: true, copy: id })),
        );
      return box.replaceChildren(
        el('p', { className: 'lead' }, t('timetable.what')),
        el(
          'div',
          { className: 'row' },
          button(
            t('timetable.usual'),
            () => send({ on: true, slots: USUAL.filter(s => favourites || s.play.group !== 'favourites') }),
            'plain main',
          ),
          ...copies,
          add,
        ),
        ...aside,
        el('p', { className: 'note' }, t(favourites ? 'timetable.usual_note' : 'timetable.usual_calm')),
        trouble,
      );
    }
    const waits = now().no_time ? [el('p', { className: 'note' }, t('lights.no_time'))] : [];
    refill(
      box,
      toggle(t('timetable.on'), on, wanted => send({ on: wanted })),
      ...waits,
      el(
        'div',
        { className: on ? 'rows' : 'rows asleep' },
        ...slots.map(s => {
          const details = [
            daysOf(s.days),
            ...(s.play ? [percent(s.brightness)] : []),
            ...(s.play?.group ? [often(s.every_min)] : []),
          ].join(' · ');
          const item = el(
            'button',
            { type: 'button', className: 'item slot', onclick: () => change(structuredClone(s)) },
            el('time', {}, s.start),
            el('b', {}, what(s.play)),
            el('span', {}, details),
            ...(on && s.id === current ? [el('em', {}, t('timetable.now'))] : []),
          );
          const empty =
            s.play?.group &&
            !groups()
              .find(g => g.id === s.play.group)
              ?.shows.some(id => find(id));
          if (empty) item.append(el('span', { className: 'hint' }, t('timetable.empty')));
          return item;
        }),
      ),
      ...aside,
      add,
      trouble,
    );
  }

  function form(slot) {
    const time = el('input', { type: 'time', value: slot.start, required: true });
    time.oninput = () => {
      slot.start = time.value;
    };
    const days = el(
      'div',
      { className: 'days', role: 'group' },
      ...EVERY_DAY.map(d => {
        const b = button(
          weekday(d, 'short'),
          () => {
            const next = slot.days.includes(d) ? slot.days.filter(x => x !== d) : [...slot.days, d].sort();
            if (next.length) slot.days = next;
            b.setAttribute('aria-pressed', slot.days.includes(d));
          },
          'day',
        );
        b.setAttribute('aria-label', weekday(d, 'long'));
        b.setAttribute('aria-pressed', slot.days.includes(d));
        return b;
      }),
    );
    days.setAttribute('aria-label', t('timetable.days'));

    const option = (value, text) => el('option', { value, textContent: text });
    const section = (label, ...options) => {
      const g = el('optgroup', {}, ...options);
      g.label = label;
      return g;
    };
    const choice = el(
      'select',
      {},
      option('off', t('timetable.dark')),
      section(t('groups.title'), ...groups().map(g => option('group ' + g.id, groupName(g)))),
      section(
        t('ui.effects'),
        ...shows()
          .filter(s => page.state().flashing !== false || !s.flashes)
          .map(s => option('show ' + s.id, titleOf(s.id))),
      ),
    );
    const [[kind, id] = []] = Object.entries(slot.play ?? {});
    choice.value = kind ? `${kind} ${id}` : 'off';
    // A group or profile that is gone: something has to be chosen anew.
    if (choice.selectedIndex < 0) {
      choice.value = 'group favourites';
      slot.play = { group: 'favourites' };
    }
    const turns = el(
      'select',
      {},
      ...[...new Set([...OFTEN, slot.every_min])].sort((a, b) => a - b).map(m => option(m, often(m))),
    );
    turns.value = slot.every_min;
    turns.onchange = () => {
      slot.every_min = Number(turns.value);
    };
    const field = (name, input) => el('label', { className: 'field' }, el('span', {}, t(name)), input);
    const changing = field('timetable.changing', turns);
    const bright = slider(t('lights.brightness'), { min: 5, max: 100, step: 5 }, slot.brightness, percent, v => {
      slot.brightness = v;
    });
    const fit = () => {
      changing.hidden = !slot.play?.group;
      bright.hidden = !slot.play;
    };
    choice.onchange = () => {
      const [chosen, one] = choice.value.split(' ');
      slot.play = chosen === 'off' ? null : { [chosen]: one };
      fit();
    };
    fit();

    box.replaceChildren(
      el(
        'form',
        {
          className: 'entry',
          onsubmit: e => {
            e.preventDefault(); // Only this entry: somebody else may be changing another one.
            send({ slot, ...(now().slots.length ? {} : { on: true }) });
          },
        },
        field('timetable.from', time),
        days,
        field('timetable.play', choice),
        changing,
        bright,
        el(
          'div',
          { className: 'row' },
          el('button', { className: 'plain main', textContent: t('timetable.save') }),
          button(t('timetable.cancel'), done),
          ...(slot.id ? [careful(t('timetable.remove'), t('timetable.sure'), () => send({ remove: slot.id }))] : []),
        ),
      ),
      trouble,
    );
  }
  function draw() {
    const table = now();
    if (!table) return;
    if (edited) {
      page.going.inside(up, t('timetable.title'), t(edited.id ? 'timetable.entry' : 'timetable.add'));
      form(edited);
    } else list(table);
  }
  if (again && unfinished[tree]) {
    edited = unfinished[tree];
    unfinished[tree] = null;
    before = '';
  }
  draw();
  let known = '';
  const unlisten = page.listen(() => {
    const news = JSON.stringify([now()?.on, now()?.no_time, now()?.slots, now()?.now, groups()]);
    if (news !== known && !edited) draw();
    known = news;
  });
  return () => {
    putAside();
    unlisten();
  };
}
