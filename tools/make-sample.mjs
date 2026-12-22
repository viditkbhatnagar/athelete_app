// Rebuilds public/sample.json, the made-up athlete behind "See it with sample data".
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { makeExport } from './make-export.mjs';
import reader from '../src/reader.js';

const KEEP_CURVES = 34; // sessions that keep their heart rate and pace curves, so the file stays small
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sample-'));
makeExport(dir, { days: 430, cut: true, owner: 'Sample ' });

const routes = fs.readdirSync(dir + '/workout-routes').map(name => ({
  name,
  text: async () => fs.readFileSync(`${dir}/workout-routes/${name}`, 'utf8'),
}));
const data = await reader.readExport(await fs.openAsBlob(dir + '/export.xml'), () => {}, routes);
const keep = data.sessions.filter(s => data.curve[s.id]).slice(-KEEP_CURVES);
data.curve = Object.fromEntries(keep.map(s => [s.id, data.curve[s.id]]));
data.at = 1;
/* made-up shot counts, in the shape the SwingVision reader gives */
data.swing = data.sessions
  .filter(s => s.ty === 'Tennis')
  .map((s, i) => ({
    t: `${s.d}T${String(Math.floor(s.at / 60)).padStart(2, '0')}:${String(s.at % 60).padStart(2, '0')}`,
    min: Math.round(s.s / 60),
    shots: Math.round((s.s / 60) * (3.1 + 0.5 * Math.sin(i / 6) + 0.45 * Math.sin(i * 2.4))),
    hr: s.hr,
  }));

const out = new URL('../public/sample.json', import.meta.url);
fs.writeFileSync(out, JSON.stringify(data));
fs.rmSync(dir, { recursive: true });
console.log(`public/sample.json: ${data.sessions.length} sessions, ${Math.round(fs.statSync(out).size / 1024)} KB`);
