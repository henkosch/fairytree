/* How a real tree looks in the picture, on every screen at home: which fir it
 * is, how high, and, as long as nobody has measured it, how wide. The 3D tree
 * follows every change; it is kept when a slider is let go or something is
 * chosen. All of it can be taken over from a sample tree, and a sample can be
 * made of the tree: a copy each time.
 */
import { button, el } from '../../ui/dom.js';
import { rebuild } from '../../ui/rebuild.js';
import { addSample } from '../../own/samples.js';
import { copyOf } from '../../../shared/tree-choice.js';
import { canWiden } from '../../../shared/trees/look.js';
import { sampleRow } from '../tree/cards.js';
import { firFields, heightField, paced, widthField } from '../tree/fields.js';

export const title = 'look.title';
export const oneTree = true;
export const keepsPicture = true;
export const ownTree = true;

export function open(box, { connection, page, t }) {
  const status = el('p', { className: 'line' });
  status.setAttribute('role', 'status');
  let look = page.picture.look();
  let layout = null;
  let saving = false;
  let waiting = null;
  let closed = false;
  let moved = {}; // the sliders' values that are not kept yet
  const sliders = paced(() => page.picture.tryLook(look));
  const moving = () => Object.keys(moved).length > 0;
  /** What this browser showed until now is what the tree looks like from the first change on. */
  const first = () => (page.state()?.look ? {} : { fir: look.fir, baubles: look.baubles });
  /** One after the other. Only what was changed here is sent: somebody else may be changing another field. */
  async function save(changes) {
    waiting = { ...waiting, ...changes };
    if (saving) return;
    saving = true;
    while (waiting) {
      const now = waiting;
      waiting = null;
      try {
        await connection.setup.saveLook(now);
        status.textContent = '';
      } catch (e) {
        status.textContent = t('ui.not_saved');
      }
    }
    saving = false;
    if (moving()) return; // a slider is on its way again
    page.picture.tryLook(null);
    if (!closed) {
      look = page.picture.look();
      draw();
    }
  }
  function move(changes) {
    look = { ...look, ...changes };
    moved = { ...moved, ...changes };
    sliders.soon(true);
  }
  function set(changes) {
    sliders.drop();
    const all = { ...first(), ...moved, ...changes };
    moved = {};
    look = { ...look, ...all };
    page.picture.tryLook(look);
    draw();
    save(all);
  }
  async function makeSample() {
    const one = addSample(await page.picture.sample(), n => t('tree.sample_n', { n }));
    if (!one) {
      status.textContent = t('tree.most');
      return;
    }
    page.going.toSample(one);
  }

  /** The samples: it can take over how one of them looks. */
  function likeASample() {
    const choose = (key, treeChoice) => set(copyOf(treeChoice).look);
    return el(
      'details',
      {},
      el('summary', {}, t('look.take')),
      el('p', { className: 'note' }, t('look.take_note')),
      sampleRow({ place: 'look ', chosen: null, choose }, t),
    );
  }
  function draw() {
    if (!layout || closed) return;
    const wide = canWiden(layout);
    const scrolled = box.querySelector('.shapes')?.scrollLeft;
    rebuild(box, () => [
      el('p', { className: 'lead' }, t('look.what')),
      ...firFields(look, set, t),
      heightField(look.height, height => move({ height }), t),
      wide ? widthField(look.width, width => move({ width }), t) : null,
      el('p', { className: 'note' }, t(wide ? 'look.width_note' : 'look.measured')),
      status,
      likeASample(),
      el(
        'section',
        {},
        el('p', { className: 'note' }, t(wide ? 'look.sample_note' : 'look.sample_measured')),
        el('div', { className: 'row' }, button(t('look.make_sample'), makeSample)),
      ),
    ]);
    if (scrolled) box.querySelector('.shapes').scrollLeft = scrolled;
  }
  box.onchange = e => {
    if (e.target.type === 'range') set({});
  };
  page.picture.ownLayout().then(now => {
    layout = now;
    draw();
  });
  const unlisten = page.listen(async () => {
    if (saving || moving()) return;
    const next = await page.picture.ownLayout();
    if (
      closed ||
      saving ||
      moving() ||
      (canWiden(next) === canWiden(layout) && JSON.stringify(page.picture.look()) === JSON.stringify(look))
    )
      return;
    layout = next;
    look = page.picture.look();
    draw();
  });
  return () => {
    closed = true;
    unlisten();
    sliders.drop();
    if (moving()) {
      const all = { ...first(), ...moved };
      moved = {};
      save(all);
    } else if (!saving) page.picture.tryLook(null);
  };
}
