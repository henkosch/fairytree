/* The 3D scan with a phone, for one tree: shows the pattern, takes the videos, has
 * them read, has the layout worked out from them, and puts it into use.
 *
 *   scan-pattern.js  the pattern that is filmed
 *   scan-videos.js   the videos, and what was read from them
 *   scan-map.js      what was worked out
 *   scan-jobs.js     the heavy work, one job at a time for the whole home
 *
 * Here is what is to be done next. Whatever may have changed that calls work();
 * asking for the state changes nothing.
 */
import { aboutVideo } from './scan/advice.js';
import { codeFor, SCAN } from '../effects/measuring/scan.js';
import livingRoom from '../shared/trees/living_room.js';
import markedTree from '../shared/trees/marked.js';
import naturalTree from '../shared/trees/natural.js';
import { log } from '../shared/node/log.js';
import { sameLights } from '../shared/same-lights.js';
import { Refused, takesBytes } from './http.js';
import { idsOf, isSame, openMap } from './scan-map.js';
import { openPattern } from './scan-pattern.js';
import { openVideos } from './scan-videos.js';

const TIDY_MS = 60e3;
/** Of the pattern, for a camera that is dazzled by it. */
const DIM = 0.3;
/** Of a tree whose turns were marked by hand, for a height of 1. */
const WIDTH = { least: 0.2, usual: 0.46, most: 1.5 };

const total = list => list.reduce((sum, value) => sum + value, 0);

/** So many marks each string needs: from one alone nobody knows how long a turn is. */
const FEWEST_MARKS = 2;
/** Marks set by hand: a list for each string of the LEDs in front. Null if that cannot be this tree. */
function layoutFromMarks({ strings, clockwise, stacked, width }, leds) {
  if (!Array.isArray(strings) || strings.length !== leds.length) return null;
  const marks = strings.map((list, s) => {
    const real = Array.isArray(list) ? list.filter(i => Number.isInteger(i) && i >= 0 && i < leds[s]) : [];
    return [...new Set(real)].sort((a, b) => a - b);
  });
  if (marks.some(list => list.length < FEWEST_MARKS)) return null;
  const itsWidth = Math.min(WIDTH.most, Math.max(WIDTH.least, Number(width) || WIDTH.usual));
  return markedTree({ leds, marks, clockwise: !!clockwise, stacked: !!stacked, width: itsWidth });
}

/**
 * store       the files of the tree
 * show        what it shows (show.js)
 * find        what an id stands for, or null (effects/engine/catalogue/catalogue.js)
 * ledsNow     tells how many LEDs each string has
 * setLayout   has the tree look at its layout again
 * jobs        those of the home (scan-jobs.js)
 * `requests` is what the page can ask: request -> handler (http.js).
 */
export function openScan(store, { show, find, ledsNow, setLayout, jobs }) {
  const videos = openVideos({ store, ledsNow, onComplete: () => work() });
  const map = openMap(store);
  const pattern = openPattern({ store, show, find });
  let job = null;                       // the one that works for this tree: { what, video, progress, stop }
  let unsolved = null;                  // the videos no map came out of: { of, why }, 'few' lights read or 'failed'
  const inUse = () => store.read('layout');

  // ------------------------------------------------------------- the next job
  /** Those that were read, of the strings there are now. */
  function readyVideos() {
    const leds = ledsNow();
    return videos.all().filter(video => video.state === 'ready' && isSame(video.leds, leds));
  }
  const cannotBeSolved = ready => unsolved?.of === idsOf(ready);
  /** Whether the map says what these videos can say. */
  const isUpToDate = ready => map.isOf(ready) || cannotBeSolved(ready);
  /** The next thing to do: read a video, or work out the map again from all of them. */
  function work() {
    map.turnAsTold();
    if (jobs.isBusy()) return;
    const waiting = videos.all().find(video => video.state === 'waiting'), ready = readyVideos();
    if (waiting && jobs.hasFfmpeg() !== false) read(waiting);
    else if (ready.length && !isUpToDate(ready)) solve(ready);
  }
  function start(message, video, done) {
    const started = jobs.start(message, answer => {
      job = null;
      if (answer.failed) log(`scan, ${message.what}:`, answer.failed, answer.detail || '');
      done(answer);
    });
    job = Object.assign(started, { what: message.what, video });
  }
  function read(video) {
    video.state = 'reading';
    start({ what: 'decode', file: videos.fileOf(video), leds: total(video.leds) }, video, ({ done: view, failed }) => {
      if (failed === 'no_ffmpeg') {
        video.state = 'waiting';
        return;
      }
      if (view) videos.change(video, { state: 'ready', view, problem: aboutVideo(view) });
      else videos.change(video, { state: 'failed', problem: failed });
      videos.deleteFilm(video);
      log(`scan: ${view ? view.points.length : 0} LEDs read from a video`);
    });
  }
  function solve(ready) {
    const told = map.direction(), views = ready.map(video => video.view), sizes = ready[0].leds;
    start({ what: 'solve', views, sizes, hints: { clockwise: told } }, null, ({ done: found, failed }) => {
      unsolved = found ? null : { of: idsOf(ready), why: failed ? 'failed' : 'few' };
      if (!found) return;
      map.take(found, ready, told);
      const well = found.seen.filter(directions => directions > 1).length;
      log(`scan: a map from ${ready.length} videos, ${well} of ${found.seen.length} LEDs seen well`);
    });
  }
  function drop(gone) {
    if (job && gone.includes(job.video)) {
      // Its film can be deleted only when nobody reads it any more.
      job.stop().then(videos.sweep);
      job = null;
    }
    videos.drop(gone);
  }

  // -------------------------------------------------------------- the layout
  function use(layout) {
    store.writeAll([store.asChange('layout_before', inUse()), store.asChange('layout', layout)]);
    setLayout();
  }
  /** The pattern counts through the LEDs of the layout, so there must be one for the strings there are. */
  function fitLayout() {
    const leds = ledsNow(), layout = inUse(), { strings } = layout || livingRoom;
    if (isSame(leds, strings.map(string => string.points.length))) return;
    // Wound the way the owner said when setting up the lights.
    const wound = layout?.wound;
    use({ ...naturalTree({ leds, ...wound }), ...(wound && { wound }), guessed: true });
  }

  // ------------------------------------------------------------- the answers
  function state() {
    const leds = ledsNow(), ready = readyVideos(), hasMap = ready.length > 0 && map.fits(leds);
    const firstPlace = ready.length ? 'left' : 'front';
    return {
      ffmpeg: jobs.hasFfmpeg(),
      system: process.platform,
      leds,
      wound: inUse()?.wound ?? null,
      cycle_s: codeFor(total(leds)).slots * SCAN.slot_s,
      pattern: pattern.isBlinking(),
      before: store.has('layout_before'),
      videos: videos.state({ progress: job?.progress ?? 0, fits: video => ready.includes(video) }),
      solving: job?.what === 'solve' ? job.progress : null,
      unsolved: cannotBeSolved(ready) ? unsolved.why : null,
      map: hasMap ? map.state(!isUpToDate(ready)) : null,
      next: hasMap ? map.next() : firstPlace,
    };
  }

  /** What the page can do. All of these answer with the state. */
  const actions = {
    pattern({ on, dim }) {
      if (!on) {
        pattern.end();
        return;
      }
      fitLayout();
      pattern.begin(dim ? { level: SCAN.level.map(value => Math.round(DIM * value)) } : {});
    },
    /** One bright LED, and the marks set so far: for telling the map by hand. */
    point({ string, at, marks }) {
      if (!Number.isInteger(string) || !Number.isInteger(at)) return;
      fitLayout();
      pattern.begin({ point: [string, at], marks: Array.isArray(marks) ? marks : [] });
    },
    remove({ id, all }) {
      drop(videos.all().filter(video => all || video.id === id));
      if (videos.all().some(video => video.state === 'ready')) return;
      map.forget();
      map.save();
    },
    settle({ clockwise }) {
      if (typeof clockwise === 'boolean') map.settle(clockwise);
    },
    use() {
      const found = map.get();
      if (!found) return;
      use(map.withWound(found.layout, found.clockwise));
      pattern.end();
    },
    by_hand(body) {
      const layout = layoutFromMarks(body, ledsNow());
      if (!layout) throw new Refused(400, 'marks');
      use(map.withWound(layout, !!body.clockwise));
      pattern.end();
    },
    /** Back to the layout before, and with another go forth again. */
    back() {
      if (store.has('layout_before')) use(store.read('layout_before'));
    },
  };
  const answerWithState = act => ({ body }) => {
    act(body);
    work();
    return state();
  };

  const leave = jobs.join(work);
  const tidy = setInterval(() => {
    videos.tidy();
    pattern.endIfForgotten();
  }, TIDY_MS);
  tidy.unref();
  return {
    requests: {
      'GET scan/state': state,
      'GET scan/map'() {
        const found = map.get();
        if (!found) throw new Refused(404, 'unknown');
        return { layout: found.layout, seen: found.seen, sides: found.sides };
      },
      'POST scan/video': ({ body }) => videos.announce(body),
      'POST scan/upload': takesBytes(videos.receive),
      ...Object.fromEntries(Object.entries(actions).map(([name, act]) => [`POST scan/${name}`, answerWithState(act)])),
    },
    /** Other strings hang on the tree, or the same ones in another order. The videos count them as they were. */
    reordered(before, after) {
      if (after.length === before.length && after.every((string, i) => sameLights(string, before[i]))) return;
      map.forget();
      if (!videos.all().length) return;
      map.save();
      const isRead = video => video.state === 'ready';
      for (const video of videos.all().filter(isRead)) videos.change(video, { leds: [] });
      drop(videos.all().filter(video => !isRead(video)));
    },
    close() {
      leave();
      clearInterval(tidy);
      videos.close();
      job?.stop();
    },
  };
}
