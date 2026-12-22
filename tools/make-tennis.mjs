// Writes public/tennis.json, the tennis a site shows to everyone who opens it.
//
//   node tools/make-tennis.mjs export.zip --name Asha [--shots profile.txt]
//
// The first file is an Apple Health export.zip, or a copy saved from the dashboard. --shots is the text of a SwingVision
// profile page. --fill 2020-09-01,2024-08-31,90,150 adds a stretch whose recordings are gone, with the shortest and longest day in
// minutes; the file keeps only that line, and the page works the estimates out and marks them. Only tennis goes in: when a session started, its minutes, shots, distance, energy and average heart rate.
// No place, no other players, no sleep or other health data.
import fs from 'node:fs';
import { parseArgs } from 'node:util';
import { page } from './page.mjs';
import reader from '../src/reader.js';

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { name: { type: 'string' }, shots: { type: 'string' }, fill: { type: 'string' }, out: { type: 'string' } },
});
const [source] = positionals;
if (!source || !values.name) {
  console.error('Usage: node tools/make-tennis.mjs <export.zip or saved copy> --name <first name> [--shots profile.txt]');
  process.exit(1);
}

let data, swing, set;
if (/\.json$/i.test(source)) ({ data, swing, set } = JSON.parse(fs.readFileSync(source, 'utf8')));
else data = await reader.readExport(await fs.openAsBlob(source));
let rows = swing?.rows ?? [];
if (values.shots) rows = page.mergeSwing(rows, page.readSwing(fs.readFileSync(values.shots, 'utf8')));

const two = n => String(n).padStart(2, '0');
const sessions = page.onCourt(page.derive(data, { ...page.BLANK, ...set }, rows)).map(s => [
  `${s.d}T${two(Math.floor(s.at / 60))}:${two(s.at % 60)}`,
  Math.round(s.min),
  s.shots ?? null,
  s.km ?? null,
  s.kcal ?? null,
  s.hr ?? null,
  ...(s.sv ? [1] : []), // 1 marks a session only SwingVision has
]);
if (!sessions.length) {
  console.error('No tennis in that file.');
  process.exit(1);
}

const [from, to, lo, hi] = (values.fill ?? '').split(',');
const fill = from ? { from, to, lo: +lo, hi: +hi } : null;
const out = values.out ?? new URL('../public/tennis.json', import.meta.url);
const list = sessions.map(s => '    ' + JSON.stringify(s)).join(',\n');
fs.writeFileSync(
  out,
  `{\n  "name": ${JSON.stringify(values.name)},\n  "end": "${data.end}",\n  "estimate": ${JSON.stringify(fill)},\n  "fields": ["start", "minutes", "shots", "km", "kcal", "heart rate", "only SwingVision"],\n  "sessions": [\n${list}\n  ]\n}\n`,
);
const shots = sessions.reduce((a, s) => a + (s[2] ?? 0), 0);
console.log(`${sessions.length} sessions, ${sessions[0][0].slice(0, 10)} to ${sessions.at(-1)[0].slice(0, 10)}, ${shots} shots`);
