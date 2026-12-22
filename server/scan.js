/* The 3D scan from the phone: takes the videos, reads the LEDs from them,
 * works out the map and puts it into use (web/ledmap.js).
 */
import fs from 'node:fs';
import path from 'node:path';
import { decode } from '../scan/decode.js';
import { solve } from '../scan/solve.js';
import { send, jsonBody } from './http.js';

const SCANS = path.join(import.meta.dirname, '..', 'scans');     // uploaded videos, what was read from them, old maps
const MAP = path.join(import.meta.dirname, '..', 'web', 'ledmap.js');

const keepOldMap = () => { fs.mkdirSync(SCANS, { recursive: true }); fs.copyFileSync(MAP, path.join(SCANS, 'ledmap-' + Date.now() + '.js')); };
const writeMap = map => fs.writeFileSync(MAP, `/* LED positions measured with the phone scan; written by server/scan.js. */\nexport default ${JSON.stringify(map)};\n`);

const views = () => {
  if (!fs.existsSync(SCANS)) return [];
  return fs.readdirSync(SCANS).filter(f => f.endsWith('.view.json')).sort()
    .map(f => ({ id: f.replace('.view.json', ''), ...JSON.parse(fs.readFileSync(path.join(SCANS, f), 'utf8')) }));
};
const brief = v => ({ id: v.id, name: v.name, leds: v.points.length, lights: v.peaks, cycles: v.cycles });
let busy = Promise.resolve();          // one video at a time: decoding is heavy
function upload(req, res, name) {
  fs.mkdirSync(SCANS, { recursive: true });
  const id = new Date().toISOString().replace(/[:.]/g, '-');
  const file = path.join(SCANS, id + (path.extname(name).toLowerCase().replace(/[^.a-z0-9]/g, '') || '.mov'));
  const out = fs.createWriteStream(file);
  req.pipe(out);
  out.on('finish', () => {
    busy = busy.then(() => decode(file)).then(view => {
      view.name = name;
      fs.writeFileSync(path.join(SCANS, id + '.view.json'), JSON.stringify(view));
      console.log(new Date().toLocaleTimeString(), 'scan', name, view.points.length, 'LEDs');
      send(res, 200, brief({ id, ...view }));
    }, e => {
      console.log('scan failed', name, e.message);
      send(res, 422, { error: e.message });
    });
  });
}
let solved = null;
function solveNow(res) {
  const vs = views();
  if (vs.length < 2) return send(res, 400, { error: 'legalább két felvétel kell' });
  const log = [];
  const result = solve(vs, m => log.push(m));
  solved = result.X.map(p => p.map(v => +v.toFixed(3)));
  const seen = result.seen;
  send(res, 200, {
    log, views: vs.length,
    twice: seen.filter(n => n >= 2).length, once: seen.filter(n => n === 1).length, never: seen.filter(n => n === 0).length,
  });
}
function applyMap(res) {
  if (!solved) return send(res, 400, { error: 'előbb számold ki a térképet' });
  keepOldMap();
  const map = { measured: new Date().toISOString(), views: views().map(v => v.name), points: solved };
  writeMap(map);
  send(res, 200, { ok: true });
}

/** /api/scan/ACTION */
export function scanRequest(req, res, action, url) {
  if (action === 'views' && req.method === 'GET') return send(res, 200, views().map(brief));
  if (action === 'upload' && req.method === 'POST') return upload(req, res, url.searchParams.get('name') || 'video.mov');
  if (action === 'remove' && req.method === 'POST') return jsonBody(req, ({ id }) => {
    for (const f of fs.existsSync(SCANS) ? fs.readdirSync(SCANS) : []) if (id && f.startsWith(id + '.')) fs.unlinkSync(path.join(SCANS, f));
    send(res, 200, { ok: true });
  });
  if (action === 'solve' && req.method === 'POST') return solveNow(res);
  if (action === 'apply' && req.method === 'POST') return applyMap(res);
  if (action === 'forget' && req.method === 'POST') { keepOldMap(); writeMap(null); return send(res, 200, { ok: true }); }
  send(res, 404, { error: 'unknown' });
}
