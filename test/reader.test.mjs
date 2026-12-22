// The reader against a made-up export whose true values are known.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { makeExport } from '../tools/make-export.mjs';
import { zip } from '../tools/zip.mjs';
import reader from '../src/reader.js';

const DAYS = 150;
let dir, truth, data;

before(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'export-'));
  truth = makeExport(dir, { days: DAYS });
  const files = fs
    .readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter(f => f.isFile())
    .map(f => path.join(f.parentPath, f.name))
    .map(f => ['apple_health_export/' + path.relative(dir, f), fs.readFileSync(f)]);
  data = await reader.readExport(new Blob([zip(files)]));
});
after(() => fs.rmSync(dir, { recursive: true, force: true }));

const day = i => new Date(Date.parse(data.start) + i * 864e5).toISOString().slice(0, 10);
function same(name, want, within) {
  data.col[name].forEach((got, i) => {
    const w = want[day(i)];
    if (w == null) return assert.equal(got, null, `${name} on ${day(i)} should be empty`);
    assert.ok(got != null && Math.abs(got - w) <= within, `${name} on ${day(i)}: got ${got}, want ${w}`);
  });
}
const pick = key => Object.fromEntries(Object.entries(truth.sleep).map(([d, night]) => [d, night[key]]));

test('covers every day of the export', () => assert.equal(data.col.steps.length, DAYS));
test('counts steps once when phone and watch both logged them', () => same('steps', truth.steps, 60));
test('recovers daily heart rate variability, resting heart rate and move energy', () => {
  same('hrv', truth.hrv, 0.06);
  same('rhr', truth.rhr, 0.06);
  same('move', truth.move, 0.6);
});
test('recovers sleep and its stages to the minute', () => {
  for (const key of ['asleep', 'deep', 'rem']) same(key, pick(key), 1);
});
test('keeps every session once, and drops copies written by a second app', () => {
  assert.equal(data.sessions.length, truth.workouts.length);
  assert.ok(data.counts.doubles > 0);
  const type = { run: 'Running', strength: 'TraditionalStrengthTraining', ride: 'Cycling', tennis: 'Tennis' };
  truth.workouts.forEach((w, i) => {
    const s = data.sessions[i];
    assert.equal(s.d, w.ds);
    assert.equal(s.ty, type[w.k]);
    assert.ok(Math.abs(s.s - w.dur) <= 1 && Math.abs((s.km || 0) - w.km) <= 0.02 && Math.abs(s.hr - w.avg) <= 1);
  });
});
test('says which app each session came from', () => {
  for (const s of data.sessions) assert.equal(data.sources[s.src].name, 'Test’s Apple Watch');
});
test('draws routes without coordinates', () => {
  const routes = Object.values(data.curve).filter(c => c.xy);
  assert.ok(routes.length > 5);
  for (const c of routes) assert.ok(c.xy.flat().every(v => Math.abs(v) < 2e4 && Number.isInteger(v * 10)));
  assert.ok(!JSON.stringify(data).includes('12.97'));
});

/* odd but real shapes of export */
const wrap = body =>
  new Blob([
    `<?xml version="1.0" encoding="UTF-8"?>\n<HealthData locale="en_IN">\n <ExportDate value="2026-12-22 17:30:00 +0530"/>\n${body}\n</HealthData>`,
  ]);
const sleep = (from, to, zone) =>
  ` <Record type="HKCategoryTypeIdentifierSleepAnalysis" sourceName="W" device="name:Apple Watch, model:Watch" startDate="${from}" endDate="${to}" value="HKCategoryValueSleepAnalysisAsleepCore">\n  <MetadataEntry key="HKTimeZone" value="${zone}"/>\n </Record>`;

test('keeps bedtime in the time zone where the night happened', async () => {
  const night = zone => reader.readExport(wrap(sleep('2026-11-02 01:00:00 +0530', '2026-11-02 08:00:00 +0530', zone)));
  const first = d => d.col.bed.find(v => v != null);
  assert.equal(first(await night('Asia/Kolkata')) - first(await night('Asia/Dubai')), 90);
});
test('reads a 12-hour clock and distances in miles', async () => {
  const d = await reader.readExport(
    wrap(
      ' <Record type="HKQuantityTypeIdentifierStepCount" sourceName="P" unit="count" startDate="2026-12-20 5:30:00 PM +0530" endDate="2026-12-20 5:35:00 PM +0530" value="400"/>\n <Workout workoutActivityType="HKWorkoutActivityTypeRunning" duration="30" durationUnit="min" totalDistance="3.1" totalDistanceUnit="mi" sourceName="W" startDate="2026-12-20 08:30:00 +0530" endDate="2026-12-20 09:00:00 +0530"/>',
    ),
  );
  assert.equal(
    d.col.steps.find(v => v),
    400,
  );
  assert.ok(Math.abs(d.sessions[0].km - 4.99) < 0.01);
});
test('keeps the fuller copy when one app saves a session twice', async () => {
  const copy = (seconds, stats) =>
      ` <Workout workoutActivityType="HKWorkoutActivityTypeTennis" duration="${seconds / 60}" durationUnit="min" sourceName="Court app" startDate="2026-12-20 19:18:29 +0530" endDate="2026-12-20 20:41:${seconds % 60} +0530">\n${stats}\n </Workout>`,
    stat = (type, attrs) => `  <WorkoutStatistics type="HKQuantityTypeIdentifier${type}" ${attrs}/>`,
    heart = stat('HeartRate', 'average="127" minimum="90" maximum="169" unit="count/min"'),
    full = [heart, stat('DistanceWalkingRunning', 'sum="3.24" unit="km"'), stat('ActiveEnergyBurned', 'sum="716" unit="kcal"')].join('\n'),
    d = await reader.readExport(wrap(copy(5000, full) + '\n' + copy(5010, heart)));
  assert.equal(d.sessions.length, 1);
  assert.equal(d.sessions[0].km, 3.24);
});
test('says what is wrong with a file it cannot use', async () => {
  const fails = (blob, message) => assert.rejects(reader.readExport(blob), { message });
  await fails(new Blob(['hello, not a zip']), 'not-zip');
  await fails(new Blob([zip([['notes.txt', 'hello']])]), 'no-xml');
  await fails(new Blob(['<?xml version="1.0"?><Other>' + ' '.repeat(100) + '</Other>']), 'empty');
  await fails(wrap(''), 'empty');
});
