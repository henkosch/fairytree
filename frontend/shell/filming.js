/* Some seconds of what plays, filmed right here, from where the cards' videos
 * are: for whoever wants to send it to somebody, and for the card of one's own show.
 */
import { find } from '../../effects/engine/catalogue/catalogue.js';
import { byId } from '../ui/dom.js';
import { canFilm, film } from '../tree3d/film.js';
import { t } from '../ui/i18n.js';

const LENGTH_S = 7;
const KEPT_NOTE_MS = 8000; // so long the note stays that all is well: it covers the tree on a phone

/** Only of profiles and recipes, as they are saved, the server can keep a video. */
const isSaved = show => !!find(show.id)?.name && !Object.keys(show.params).length;

/** `title()` is what the film is called. `redraw()` draws the page's buttons anew. */
export function openFilming({ view, realTree, picture, current, screenOwner, title, redraw }) {
  let running = null; // ends the film when aborted
  let says = () => ''; // the note beside it, in whatever language is chosen meanwhile
  let hiding = 0; // while the note says that all is well: it goes by itself then

  const abort = () => running?.abort();
  function say(text) {
    says = text;
    write();
  }
  const write = () => {
    byId('filmedText').textContent = says();
  };
  function hideGoodNews() {
    if (!hiding) return;
    clearTimeout(hiding);
    hiding = 0;
    byId('filmed').hidden = true;
  }
  /** The film, or null. It ends early when `ending` says so, or when the page is out of sight, for then it
   * draws nothing. */
  async function record(ending) {
    const stop = () => ending.abort();
    const stopped = new Promise(done => ending.signal.addEventListener('abort', done));
    document.addEventListener('visibilitychange', stop);
    view.pause(false);
    view.film(true);
    document.body.classList.add('filming');
    say(() => t('ui.filming', { n: LENGTH_S }));
    redraw();
    let made = null;
    try {
      await Promise.race([view.ready(), stopped]);
      made = await film(view.canvas, LENGTH_S, ending.signal);
    } catch (e) {
      console.error('not filmed:', e);
    }
    document.removeEventListener('visibilitychange', stop);
    view.film(false);
    document.body.classList.remove('filming');
    return made;
  }
  function offer({ video, ending }, name) {
    URL.revokeObjectURL(byId('filmVideo').src);
    byId('filmVideo').src = byId('filmFile').href = URL.createObjectURL(video);
    byId('filmFile').download = `${name}.${ending}`;
    byId('filmFile').hidden = byId('filmVideo').hidden = false;
    say(() => t('ui.filmed'));
  }
  /** The server keeps it as the video on the card of that show. */
  async function keep(show, video, name) {
    say(() => t('ui.film_sending'));
    try {
      await realTree.connection.saveClip(show.id, video);
    } catch (e) {
      say(() => t(e.status === 501 ? 'ui.film_no_ffmpeg' : 'ui.film_not_kept'));
      return;
    }
    say(() => t('ui.film_kept', { title: name }));
    hiding = setTimeout(hideGoodNews, KEPT_NOTE_MS);
  }
  async function start() {
    hideGoodNews();
    const show = current.show;
    const name = title();
    const willBeKept = realTree.connection.can.clips && !screenOwner.guest && isSaved(show) && picture.isOwn();
    byId('filmed').hidden = false;
    byId('filmFile').hidden = byId('filmVideo').hidden = true;
    if (!canFilm(view.canvas)) return say(() => t('ui.film_cannot'));
    const ending = (running = new AbortController());
    const made = await record(ending);
    running = null;
    redraw();
    if (!made) {
      byId('filmed').hidden = ending.signal.aborted;
      return say(() => t('ui.film_failed'));
    }
    offer(made, name);
    if (willBeKept) await keep(show, made.video, name);
  }

  byId('film').onclick = () => (running ? abort() : start());
  byId('filmedClose').onclick = () => {
    abort();
    byId('filmed').hidden = true;
  };
  return {
    /** The news of the current show. */
    hear(what, { show, before } = {}) {
      if (what === 'returned' || (what === 'plays' && !screenOwner.guest)) abort();
      if (what === 'plays' && show.id !== before.id) hideGoodNews();
    },
    get isRunning() {
      return running !== null;
    },
    abort,
    /** The note again, in another language. */
    write,
  };
}
