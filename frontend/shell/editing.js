/* The way to where something is changed: an effect made of layers in the lab, a
 * program in the effect editor, and the colours of everything else at its card.
 */
import { find } from '../../effects/engine/catalogue/catalogue.js';
import { codeIn } from '../../effects/engine/catalogue/settings.js';
import { need } from '../ui/i18n.js';
import { entryOf } from '../own/effects.js';
import { load } from '../panels/index.js';

export function openEditing({ navigation, sheet, current, screenOwner, links }) {
  const inLab = wish => navigation.go('mine', { open: 'lab', wish });
  const inEditor = wish => navigation.go('mine', { open: 'code', wish });
  const colours = id => (sheet.shown?.key === `tune:${id}` ? navigation.sheet(null) : sheet.tuneAt(id));
  const isLayers = show => !!show.effect.defaults.recipe;

  /** Opens one of one's own (own/effects.js) where it was made. */
  function own({ kind, id, key }) {
    if (kind === 'layers') return inLab(key ? { draft: key } : { show: id });
    if (kind === 'code') return inEditor({ work: key });
    if (kind === 'file') return inEditor({ file: id });
    return colours(id);
  }
  /** The button for the colours of what plays. */
  function tuneCurrent() {
    const { guest } = screenOwner;
    if (guest?.tune) return guest.tune();
    if (isLayers(current.show)) inLab({ playing: true });
    else sheet.toggle('tune');
  }
  return {
    own,
    tuneCurrent,
    /** The effect editor, as it was left. */
    program: () => inEditor(),
    /** The pencil on a card. */
    show(id) {
      const entry = entryOf(id);
      if (entry) return own(entry);
      return isLayers(find(id)) ? inLab({ show: id }) : colours(id);
    },
    /** The pencil beside the name of what plays. */
    editCurrent() {
      const entry = entryOf(current.show.id);
      if (entry?.kind === 'code' || entry?.kind === 'file') own(entry);
      else tuneCurrent();
    },
    /** A link can carry a program, for the effect editor. It is only shown there: running it is up to its reader. */
    async linkedCode() {
      const word = codeIn(location.hash);
      const editor = await load('code', need);
      links.forget();
      editor.receive(word);
      await inEditor({ received: true });
    },
  };
}
