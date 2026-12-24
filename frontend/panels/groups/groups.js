/* Favourite groups: what is in them, and what they are called. */
import { el, button, careful } from '../../ui/dom.js';
import { keyed } from '../../ui/rebuild.js';
import { find, shows } from '../../../effects/engine/catalogue/catalogue.js';
import { FAVOURITES } from '../../../effects/engine/catalogue/book.js';
import { groupName, nextName, titleOf } from '../../ui/names.js';
import { thumb } from '../../tree3d/drawn.js';
import { memory } from '../../data/storage.js';

export const title = 'groups.title';

let last = null; // the group that was open when another language was chosen

/** `wish` is what it is opened for: `{ group: id }`, or `{ new: true }` for another one. */
export function open(box, { connection, page, t, again, wish = {} }) {
  let chosen = wish.group ?? (again ? last : null); // the id of the group being looked at
  const up = () => {
    chosen = null;
    draw();
  };
  const groups = () => page.state()?.groups || [];
  const trouble = el('p', { className: 'note', role: 'status' });
  /** Whatever goes wrong is said, and the panel shows what is really kept. */
  const keep = promise =>
    promise.then(
      answer => {
        trouble.textContent = '';
        return answer;
      },
      () => {
        trouble.textContent = t('ui.not_saved');
        draw();
      },
    );

  /** A name is asked for in place of what was tapped. */
  function ask(place, name, then) {
    const input = el('input', { type: 'text', value: name, maxLength: 60, enterKeyHint: 'done' });
    input.setAttribute('aria-label', t('groups.name'));
    place.replaceWith(
      el(
        'form',
        {
          className: 'name',
          onsubmit: e => {
            e.preventDefault();
            if (input.value.trim()) then(input.value);
          },
          onkeydown: e => {
            if (e.key === 'Escape') {
              e.stopPropagation();
              draw();
            }
          },
        },
        input,
        el('button', { className: 'plain main', textContent: t('groups.save') }),
        button(t('groups.cancel'), draw),
      ),
    );
    input.focus();
    input.select();
  }
  function about(group, { rotate, group: inTurn }) {
    if (rotate && inTurn === group.id) return t('groups.taking_turns');
    const count = group.shows.filter(id => find(id)).length;
    return count ? t('groups.count', { n: count }) : t('groups.empty');
  }
  function list() {
    const state = page.state();
    const add = button(t('groups.new'), () =>
      ask(
        add,
        nextName(n => t('groups.group_n', { n }), state.groups.map(groupName)),
        async name => {
          chosen = (await keep(connection.saveGroup({ name }))) ?? null;
          // Made with the + above the cards: they show it when somebody goes back, ready to be filled.
          if (chosen && wish.new) memory.set({ mood: '', onlyFavourites: true, group: chosen });
          draw();
        },
      ),
    );
    box.replaceChildren(
      el('p', { className: 'lead' }, t('groups.what')),
      el(
        'div',
        { className: 'rows' },
        ...groups().map(g => {
          return el(
            'button',
            {
              type: 'button',
              className: 'item',
              onclick: () => {
                chosen = g.id;
                draw();
              },
            },
            el('b', {}, groupName(g)),
            el('span', {}, about(g, state)),
          );
        }),
      ),
      keyed('new', add),
      trouble,
    );
  }
  function edit(group) {
    const inside = new Set(group.shows);
    const row = show => {
      const tick = el('input', { type: 'checkbox', checked: inside.has(show.id) });
      tick.onchange = () => {
        if (tick.checked) inside.add(show.id);
        else inside.delete(show.id);
        keep(connection.favourite(show.id, tick.checked, group.id));
      };
      return el('label', { className: 'pickable' }, thumb(show), el('span', {}, titleOf(show.id)), tick);
    };
    // Those of the group first; they stay where they are while somebody taps.
    const all = shows();
    const first = all.filter(s => inside.has(s.id));
    const others = all.filter(s => !inside.has(s.id));
    const rename = button(t('groups.rename'), () =>
      ask(tools, groupName(group), async name => {
        await keep(connection.saveGroup({ id: group.id, name }));
        draw();
      }),
    );
    const tools = el(
      'div',
      { className: 'row' },
      rename,
      ...(group.id === FAVOURITES
        ? []
        : [
            careful(t('groups.remove'), t('groups.sure'), async () => {
              if (await keep(connection.remove(group.id).then(() => true))) page.going.up();
            }),
          ]),
    );
    box.replaceChildren(
      tools,
      trouble,
      ...(first.length ? [el('div', { className: 'rows' }, ...first.map(row))] : []),
      el('h3', {}, t('groups.others')),
      el('div', { className: 'rows' }, ...others.map(row)),
    );
  }
  function draw() {
    const group = groups().find(g => g.id === chosen);
    if (group) {
      page.going.inside(up, t('groups.title'), groupName(group));
      edit(group);
    } else if (chosen) page.going.up();
    else list();
  }
  draw();
  // When the page has put the panel up and gone to its beginning: the field for the name is at the end of it.
  if (wish.new) requestAnimationFrame(() => box.querySelector('[data-key=new]')?.click());
  // The list follows the news; a group that somebody edits here is left alone.
  let known = '';
  const unlisten = page.listen(state => {
    const now = JSON.stringify([state?.groups, state?.rotate, state?.group]);
    if (now === known) return;
    known = now;
    if (!chosen && !box.querySelector('form')) draw();
    else if (chosen && !groups().some(g => g.id === chosen)) draw();
  });
  return () => {
    last = chosen;
    unlisten();
  };
}
