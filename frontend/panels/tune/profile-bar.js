/* In the tuning panel: keep what was tuned as a profile, and look after the
 * profiles there are.
 */
import { el, button, careful } from '../../ui/dom.js';
import { find, shows } from '../../../effects/engine/catalogue/catalogue.js';
import { touch } from '../../own/drafts.js';
import { freeName, titleOf } from '../../ui/names.js';
import { settings } from '../../../effects/engine/catalogue/settings.js';

/** Elements for what plays now. `page` is the panels' way to it. */
export function profileBar({ connection, page, t }) {
  // An effect somebody wrote is a file: it is not renamed or removed here.
  const show = page.show.now();
  const of = find(show.id);
  const isProfile = !!of?.name && !of.titles;
  const changed = Object.keys(show.params).length > 0;
  const box = el('div', { className: 'keep' });
  /** As it is when somebody saves: they may have gone on tuning since this was drawn. */
  const latest = () => settings(page.show.now());

  async function save(profile) {
    let id;
    try {
      id = await connection.saveProfile(profile);
    } catch (e) {
      box.append(el('p', { className: 'note', role: 'status' }, t('ui.not_saved')));
      return;
    }
    touch(id);
    page.show.become(id);
  }
  /** Asks for a name in place of the buttons. */
  function ask(name, then) {
    const input = el('input', { type: 'text', value: name, maxLength: 60, enterKeyHint: 'done' });
    input.setAttribute('aria-label', t('profiles.name'));
    const form = el(
      'form',
      {
        className: 'name',
        onsubmit: e => {
          e.preventDefault();
          if (input.value.trim()) then(input.value);
        },
        // Only the form: what it is in stays open.
        onkeydown: e => {
          if (e.key === 'Escape') {
            e.stopPropagation();
            buttons();
            box.querySelector('button')?.focus();
          }
        },
      },
      input,
      el('button', { className: 'plain main', textContent: t('profiles.save') }),
      button(t('profiles.cancel'), buttons),
    );
    box.replaceChildren(form);
    input.focus();
    input.select();
  }
  /** A name that is not taken: "Aurora 2". */
  const free = () =>
    freeName(
      show.name || titleOf(show.id),
      shows().map(one => titleOf(one.id)),
    );
  const saveAs = () => ask(free(), name => save({ name, effect: show.effect.id, params: latest() }));
  function buttons() {
    const row = el('div', { className: 'row' });
    if (isProfile && changed)
      row.append(button(t('profiles.save'), () => save({ id: show.id, params: latest() }), 'plain main'));
    if (isProfile || changed)
      row.append(
        button(
          t(changed ? 'profiles.save_as' : 'profiles.copy'),
          saveAs,
          changed && !isProfile ? 'plain main' : 'plain',
        ),
      );
    if (isProfile && !changed)
      row.append(button(t('profiles.rename'), () => ask(titleOf(show.id), name => save({ id: show.id, name }))));
    if (isProfile && !changed)
      row.append(
        careful(t('profiles.remove'), t('profiles.sure'), () =>
          connection.remove(show.id).catch(() => box.append(el('p', { className: 'note' }, t('ui.not_saved')))),
        ),
      );
    box.replaceChildren(row);
  }
  buttons();
  return box;
}
