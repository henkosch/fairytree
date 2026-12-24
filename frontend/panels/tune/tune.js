/* Colours and tempo of what plays. It works on a copy of the parameters and
 * hands every change to the page, which shows it at once.
 *
 * It follows the same contract as the panels (docs/contracts/page.md, Panel).
 */
import { find } from '../../../effects/engine/catalogue/catalogue.js';
import { changed, settings } from '../../../effects/engine/catalogue/settings.js';
import { button, el } from '../../ui/dom.js';
import { keepChanges, oldChangesTo } from '../../own/drafts.js';
import { titleOf } from '../../ui/names.js';
import { profileBar } from './profile-bar.js';
import { refill } from '../../ui/refill.js';
import { controls, shuffle } from '../../ui/setting-controls.js';

export const title = 'tuning.title';

export function open(box, { connection, page, t }) {
  let show = page.show.now();
  let bar = null; // what can be done with it as a profile (profile-bar.js)
  let offered = ''; // what the bar was made for
  const reset = button(t('tuning.reset'), () => apply({}));
  const row = (...buttons) => el('div', { className: 'row' }, ...buttons);
  const note = key => el('p', { className: 'note' }, t(key));

  /** Makes the bar anew when something else can be done; not while somebody types a name in it. */
  function keepBar() {
    const isTuned = Object.keys(show.params).length > 0;
    const now = `${show.id} ${isTuned} ${show.name}`;
    reset.disabled = !isTuned;
    if (now === offered) return;
    offered = now;
    const next = profileBar({ connection, page, t });
    bar?.replaceWith(next);
    bar = next;
  }
  function change(params) {
    show = { ...show, params };
    page.show.change(params);
    keepBar();
  }
  /** What a person sets counts from the effect's own; kept is what differs from the show's. */
  const setAll = wanted => change(changed(wanted, { ...show.effect.defaults, ...show.base }));
  /** These changes and no others. */
  function apply(params) {
    change(params);
    draw();
  }

  /** Somebody saved it anew since it was tuned here: then the changes from before wait until they are asked for. */
  function oldChanges() {
    const old = Object.keys(show.params).length ? undefined : oldChangesTo(show.id);
    if (!old) return null;
    function forget() {
      keepChanges(show.id, {});
      draw();
    }
    const buttons = [button(t('tuning.old_again'), () => apply(old)), button(t('tuning.old_forget'), forget)];
    return el('div', { className: 'away' }, el('p', {}, t('tuning.old_changes')), row(...buttons));
  }
  /** One of ours can be looked into, and changed further, as a program. */
  function asProgram() {
    if (show.name || find(show.id)?.name) return null;
    const lookInside = () => page.going.open('code', { inside: show.id });
    return el(
      'div',
      { className: 'further' },
      el('span', {}, t('tuning.further')),
      button(t('tuning.by_code'), lookInside, 'link'),
    );
  }
  /** One made of layers has its colours in them. */
  function inLayers() {
    return [
      note('tuning.in_layers'),
      row(button(t('tuning.to_lab'), () => page.going.open('lab', { playing: true }), 'plain main')),
    ];
  }
  const draw = () => refill(box, parts);
  function parts() {
    if (show.id === null) return [el('p', { className: 'note' }, titleOf(null))];
    const own = show.effect.defaults;
    const heading = el('p', { className: 'playing' }, show.name || titleOf(show.id));
    if (own.recipe) return [heading, oldChanges(), ...inLayers()];
    offered = '';
    keepBar();
    const now = settings(show);
    const all = controls({ own, now, set: setAll });
    const old = oldChanges();
    const dice = shuffle({ own, set: seeds => setAll({ ...settings(show), ...seeds }) });
    const settable = all.length || old ? all : [note('tuning.nothing')];
    return [heading, row(bar, reset, dice), old, ...settable, asProgram()];
  }
  draw();
  // Another effect may start (the tree's favourites take turns), or somebody
  // else may tune this one: then the panel shows that.
  return page.show.watch(next => {
    show = next;
    draw();
  });
}
