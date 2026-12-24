/* The switch in the effect editor that puts what is being written on the real
 * tree, too. It stays on from one work to the next, and while the editor is opened
 * again in another language. It goes off with the editor.
 */
import livingRoom from '../../../shared/trees/living_room.js';
import { el, toggle } from '../../ui/dom.js';
import { rebuild } from '../../ui/rebuild.js';
import { treeName } from '../../ui/names.js';
import { openFeed } from './feed.js';
import { signedOut } from '../../data/sign-in-again.js';

const AGAIN_MS = 1500; // so soon the editor is back if it is only opened again
const SAID = {
  waiting: 'code.tree_waiting',
  on: 'code.tree_on',
  broken: 'code.tree_broken',
  flashes: 'code.tree_flashes',
  stands: 'code.tree_stands',
  slow: 'code.tree_slow',
};
/** Why it is off, as the server says it (server/inputs/editor-pictures.js), or the page itself. */
const ENDED = {
  chosen: 'code.tree_chosen',
  lights: 'code.tree_lights',
  silent: 'code.tree_silent',
  setup: 'code.tree_setup',
  measuring: 'code.tree_measuring',
  flashing: 'code.tree_flashing',
  busy: 'code.tree_busy',
  forgotten: 'code.tree_forgotten',
  long: 'code.tree_long',
  reloaded: 'code.tree_reloaded',
  signed_out: 'code.tree_signed_out',
};

/** While it is on: { connection, feed, said: [key, message], seconds, changed, leaving }. */
let running = null;
/** Why it went off by itself, as the key of a text, until somebody switches it on again or leaves the editor. */
let off = '';
function stop() {
  clearTimeout(running?.leaving);
  running?.feed?.stop();
  running = null;
  off = '';
}

/** The page is closed or loaded again: the next one in this tab says why the tree does not show the code any more. */
const NOTE = 'magic-fairy-tree-live';
function leave() {
  if (!running) return;
  stop();
  try {
    sessionStorage.setItem(NOTE, signedOut ? 'signed_out' : 'reloaded');
  } catch (e) {
    /* then nothing is said */
  }
}
function whyLeft() {
  try {
    const why = sessionStorage.getItem(NOTE);
    sessionStorage.removeItem(NOTE);
    return ENDED[why] ?? '';
  } catch (e) {
    return '';
  }
}

/** `seconds()` is how far the effect is on the screen, or null. Returns the switch as `box`, a `note` on how it
 * goes, and what the editor tells it: play(text, settings, { sound }) for every version that works, `sound` being whether it
 * moves to sound, tune(settings), touch()
 * for every change, also one that does not work yet, waits()
 * while nothing of what is open runs, close(). */
export function onTree({ connection, page, t, seconds }) {
  const box = el('div', { className: 'code-tree' });
  const note = el('p', { className: 'code-tree-note' });
  note.setAttribute('role', 'status');
  let latest = null; // what works: [text, settings]
  let isToSound = false;
  let idle = false; // whether nothing of what is open runs
  let drawn = ''; // the switch as it stands there

  /** On the tree is still what was open before. */
  const plays = () => !!running && running.said[0] !== SAID.waiting;
  const isBefore = () => plays() && idle;
  /** Its pictures are sent ahead, and nobody knows ahead what a microphone will hear (docs/contracts/code.md). */
  const hasOtherSound = () => plays() && !idle && isToSound && page.sound.isListening();
  function draw() {
    const { trees, tree } = page.state() ?? {};
    box.hidden = !connection.can.tree && !running;
    const [key, message] = isBefore() ? ['code.tree_before'] : (running?.said ?? [off]);
    const said = [key && t(key, { message }), hasOtherSound() && t('code.tree_rhythm')].filter(Boolean).join(' ');
    if (note.textContent !== said) note.textContent = said;
    note.classList.toggle('wrong', !!key && !['code.tree_on', 'code.tree_waiting', 'code.tree_before'].includes(key));
    const name = trees ? t('code.on_tree_named', { name: treeName(trees, tree) }) : t('code.on_tree');
    if (drawn === name + !!running) return;
    drawn = name + !!running;
    function switchTo(on) {
      stop();
      if (on) start();
      heard();
    }
    rebuild(box, () => [toggle(name, !!running, switchTo)]);
  }
  async function start() {
    addEventListener('pagehide', leave);
    const begun = (running = { connection, said: ['code.tree_waiting'], seconds, changed: heard });
    const ended = why => {
      if (begun !== running) return;
      clearTimeout(begun.leaving);
      running = null;
      off = ENDED[why] ?? 'code.tree_gone';
      begun.changed();
    };
    let layout;
    try {
      layout = (await connection.layout()) ?? livingRoom;
    } catch (e) {
      return ended('gone');
    }
    if (begun !== running) return;
    begun.feed = openFeed({
      requests: connection.live,
      layout,
      ended,
      seconds: () => begun.seconds(),
      mayFlash: () => page.state()?.flashing !== false,
      tell(what, message) {
        begun.said = [SAID[what], message];
        if (begun === running) begun.changed();
      },
    });
    if (latest) begun.feed.play(...latest);
  }
  const heard = () => {
    draw();
    page.redraw();
  };

  page.screen.codeOnTree(() => {
    if (!plays()) return null;
    return isBefore() ? 'before' : 'this';
  });
  // Opened again: it goes on. For another real tree somebody has to say so anew.
  if (running && running.connection !== connection) stop();
  if (running) {
    clearTimeout(running.leaving);
    Object.assign(running, { seconds, changed: heard });
  } else off ||= whyLeft();
  const unlisten = page.listen(draw);
  draw();
  return {
    box,
    note,
    play(text, settings, { sound = false } = {}) {
      latest = [text, settings];
      isToSound = sound;
      if (idle) {
        idle = false;
        heard();
      } else draw();
      running?.feed?.play(text, settings);
    },
    tune(settings) {
      if (latest) latest[1] = settings;
      running?.feed?.tune(settings);
    },
    touch() {
      running?.feed?.touch();
    },
    waits() {
      latest = null;
      idle = true;
      heard();
    },
    close() {
      unlisten();
      if (running) Object.assign(running, { seconds: () => null, changed() {}, leaving: setTimeout(stop, AGAIN_MS) });
      else off = '';
    },
  };
}
