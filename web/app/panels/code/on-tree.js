/* The switch in the effect editor that puts what is being written on the real
 * tree, too. It stays on from one work to the next, while the editor is opened
 * again in another language, and while a tree for the screen is chosen on top of
 * it. It goes off with the editor.
 */
import livingRoom from '../../../trees/living_room.js';
import { el, refill, toggle } from '../../dom.js';
import { treeName } from '../../names.js';
import { openFeed } from './feed.js';

const AGAIN_MS = 1500;           // so soon the editor is back if it is only opened again
const SAID = {
  waiting: 'code.tree_waiting', on: 'code.tree_on', broken: 'code.tree_broken', flashes: 'code.tree_flashes', stands: 'code.tree_stands', slow: 'code.tree_slow',
};
/** Why it is off, as the server says it (server/live.js), or `gone`. */
const ENDED = {
  chosen: 'code.tree_chosen', lights: 'code.tree_lights', silent: 'code.tree_silent', setup: 'code.tree_setup', measuring: 'code.tree_measuring', flashing: 'code.tree_flashing', busy: 'code.tree_busy',
};

/** While it is on: { connection, feed, said: [key, message], seconds, changed, leaving }. */
let running = null;
/** Why it went off by itself, as the key of a text, until somebody switches it on again or leaves the editor. */
let off = '';
function stop() { clearTimeout(running?.leaving); running?.feed?.stop(); running = null; off = ''; }

/** `seconds()` is how far the effect is on the screen, or null. Returns the switch as `box`, a `note` on how it
 * goes, and what the editor tells it: play(text, settings) for every version that works, tune(settings), waits()
 * while nothing of what is open runs, close(). */
export function onTree({ connection, page, t, seconds }) {
  const box = el('div', { className: 'code-tree' }), note = el('p', { className: 'code-tree-note' });
  note.setAttribute('role', 'status');
  let latest = null, idle = false, drawn = '';     // what works: [text, settings], whether nothing of what is open runs, and the switch as it stands there

  /** On the tree is still what was open before. */
  const plays = () => !!running && running.said[0] !== SAID.waiting, isBefore = () => plays() && idle;
  function draw() {
    const { trees, tree } = page.state() ?? {};
    box.hidden = !connection.can.tree && !running;
    const [key, message] = isBefore() ? ['code.tree_before'] : running?.said ?? [off];
    const said = key ? t(key, { message }) : '';
    if (note.textContent !== said) note.textContent = said;
    note.classList.toggle('wrong', !!key && !['code.tree_on', 'code.tree_waiting', 'code.tree_before'].includes(key));
    const name = trees ? t('code.on_tree_named', { name: treeName(trees, tree) }) : t('code.on_tree');
    if (drawn === name + !!running) return;
    drawn = name + !!running;
    refill(box, toggle(name, !!running, on => { stop(); if (on) start(); heard(); }));
  }
  async function start() {
    addEventListener('pagehide', stop);
    const mine = running = { connection, said: ['code.tree_waiting'], seconds, changed: heard };
    const ended = why => { if (mine !== running) return; clearTimeout(mine.leaving); running = null; off = ENDED[why] ?? 'code.tree_gone'; mine.changed(); };
    let layout;
    try { layout = await connection.layout() ?? livingRoom; } catch (e) { return ended('gone'); }
    if (mine !== running) return;
    mine.feed = openFeed({
      requests: connection.live, layout, ended,
      seconds: () => mine.seconds(), mayFlash: () => page.state()?.flashing !== false,
      tell(what, message) { mine.said = [SAID[what], message]; if (mine === running) mine.changed(); },
    });
    if (latest) mine.feed.play(...latest);
  }
  const heard = () => { draw(); page.refresh(); };

  page.codeOnTree = () => plays() && (isBefore() ? 'before' : 'this');
  // Opened again: it goes on. For another real tree somebody has to say so anew.
  if (running && running.connection !== connection) stop();
  if (running) { clearTimeout(running.leaving); Object.assign(running, { seconds, changed: heard }); }
  const unlisten = page.listen(draw);
  draw();
  return {
    box, note,
    play(text, settings) { latest = [text, settings]; if (idle) { idle = false; heard(); } running?.feed?.play(text, settings); },
    tune(settings) { if (latest) latest[1] = settings; running?.feed?.tune(settings); },
    waits() { latest = null; idle = true; heard(); },
    close() {
      unlisten();
      const left = () => { if (page.isOpen('code')) running.leaving = setTimeout(left, AGAIN_MS); else stop(); };
      if (running) Object.assign(running, { seconds: () => null, changed() {}, leaving: setTimeout(left, AGAIN_MS) }); else off = '';
    },
  };
}
