/* The 3D scan from the phone: takes the videos, reads the LEDs from them,
 * works out the layout and puts it into use. The videos and what was read from
 * them stay in the data folder, under scans/.
 */
import fs from 'node:fs';
import path from 'node:path';
import { decode } from '../scan/decode.js';
import { solve } from '../scan/solve.js';
import { send, jsonBody } from './http.js';
import { log } from './log.js';

/** Answers /api/scan/ACTION. `useLayout` puts a new layout on the tree and keeps it. */
export function openScan(store, useLayout) {
  const views = () => {
    const folder = store.folder('scans');
    return fs.readdirSync(folder).filter(f => f.endsWith('.view.json')).sort()
      .map(f => ({ id: f.replace('.view.json', ''), ...JSON.parse(fs.readFileSync(path.join(folder, f), 'utf8')) }));
  };
  const brief = v => ({ id: v.id, name: v.name, leds: v.points.length, lights: v.peaks, cycles: v.cycles });

  let busy = Promise.resolve();          // one video at a time: decoding is heavy
  function upload(req, res, name) {
    const folder = store.folder('scans'), id = new Date().toISOString().replace(/[:.]/g, '-');
    const file = path.join(folder, id + (path.extname(name).toLowerCase().replace(/[^.a-z0-9]/g, '') || '.mov'));
    const out = fs.createWriteStream(file);
    req.pipe(out);
    out.on('error', e => { log('video not saved:', e.message); send(res, 500, { error: 'could not save' }); });
    out.on('finish', () => {
      busy = busy.then(() => decode(file)).then(view => {
        view.name = name;
        fs.writeFileSync(path.join(folder, id + '.view.json'), JSON.stringify(view));
        log('scan', view.points.length, 'LEDs');
        send(res, 200, brief({ id, ...view }));
      }, e => {
        log('scan failed:', e.message);
        send(res, 422, { error: e.message });
      });
    });
  }

  let solved = null;
  function solveNow(res) {
    const vs = views();
    if (vs.length < 2) return send(res, 400, { error: 'at least two videos are needed' });
    const lines = [];
    const result = solve(vs, m => lines.push(m)), seen = result.seen;
    solved = result.X.map(p => p.map(v => +v.toFixed(3)));
    send(res, 200, {
      log: lines, views: vs.length,
      twice: seen.filter(n => n >= 2).length, once: seen.filter(n => n === 1).length, never: seen.filter(n => n === 0).length,
    });
  }
  function apply(res) {
    if (!solved) return send(res, 400, { error: 'work out the layout first' });
    const half = solved.length / 2;      // the scan knows two strings of the same length so far
    useLayout({ strings: [{ points: solved.slice(0, half) }, { points: solved.slice(half) }] });
    send(res, 200, { ok: true });
  }

  return (req, res, action, url) => {
    if (action === 'views' && req.method === 'GET') return send(res, 200, views().map(brief));
    if (action === 'upload' && req.method === 'POST') return upload(req, res, url.searchParams.get('name') || 'video.mov');
    if (action === 'remove' && req.method === 'POST') return jsonBody(req, res, ({ id }) => {
      const folder = store.folder('scans');
      for (const f of fs.readdirSync(folder)) if (id && f.startsWith(id + '.')) fs.unlinkSync(path.join(folder, f));
      send(res, 200, { ok: true });
    });
    if (action === 'solve' && req.method === 'POST') return solveNow(res);
    if (action === 'apply' && req.method === 'POST') return apply(res);
    if (action === 'forget' && req.method === 'POST') { useLayout(null); return send(res, 200, { ok: true }); }
    send(res, 404, { error: 'unknown' });
  };
}
