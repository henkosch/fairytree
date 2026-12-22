/* The switch in the effect editor that puts what is being written on the real
 * tree, too. It stays on from one work to the next, and while the editor is
 * opened again (another language, another tree on the screen); it goes off with the editor.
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
function stop() { clearTimeout(running?.leaving); running?.feed?.stop(); running = null; }
addEventListener('pagehide', stop);

/** `seconds()` is how far the effect is on the screen, or null. Returns the switch as `box`, and what the editor
 * tells it: play(text, settings) for every version that works, tune(settings), close(). `turned()` is called when it went on or off. */
export function onTree({ connection, page, t, seconds, turned }) {
  const box = el('div', { className: 'code-tree' }), note = el('span', {});
  note.setAttribute('role', 'status');
  let latest = null, off = '', drawn = ''; // what works: [text, settings], why the switch went off, and the switch as it stands there

  function draw() {
    const { trees, tree } = page.state() ?? {};
    box.hidden = !connection.can.tree && !running;
    const [key, message] = running?.said ?? [off];
    const said = key ? t(key, { message }) : '';
    if (note.textContent !== said) note.textContent = said;
    note.classList.toggle('wrong', !!key && !['code.tree_on', 'code.tree_waiting'].includes(key));
    const name = trees ? t('code.on_tree_named', { name: treeName(trees, tree) }) : t('code.on_tree');
    if (drawn === name + !!running) return;
    drawn = name + !!running;
    refill(box, toggle(name, !!running, on => { off = ''; if (on) start(); else stop(); draw(); turned(); }), note);
  }
  async function start() {
    const mine = running = { connection, said: ['code.tree_waiting'], seconds, changed: heard };
    const ended = why => { if (mine !== running) return; running = null; mine.changed(ENDED[why] ?? 'code.tree_gone'); };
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
  const heard = why => { if (typeof why === 'string') off = why; draw(); turned(); };

  // Opened again: it goes on. For another real tree somebody has to say so anew.
  if (running?.connection !== connection) stop();
  if (running) { clearTimeout(running.leaving); Object.assign(running, { seconds, changed: heard }); }
  const unlisten = page.listen(draw);
  draw();
  return {
    box,
    get on() { return !!running; },
    play(text, settings) { latest = [text, settings]; running?.feed?.play(text, settings); },
    tune(settings) { if (latest) latest[1] = settings; running?.feed?.tune(settings); },
    close() {
      unlisten();
      if (!running) return;
      Object.assign(running, { seconds: () => null, changed() {}, leaving: setTimeout(stop, AGAIN_MS) });
    },
  };
}
