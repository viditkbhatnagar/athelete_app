// The phone's daily numbers: reading them, saving them, and who may see them.
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addDays, addWorkouts, intake, publicRows } from '../lib/intake.mjs';
import { court, metric, sent } from './phone.mjs';

const KEY = 'ABCDE-FGHJK-MNPQR-STVWX';
process.env.STORE_DIR = mkdtempSync(join(tmpdir(), 'store-'));
const [health, doc, tennis] = await Promise.all(['health', 'doc', 'tennis'].map(n => import(`../api/${n}.mjs`)));

test('turns the phone’s numbers into the dashboard’s, in its units', () => {
  const { days } = intake(sent);
  assert.deepEqual(days['2026-12-22'], { steps: 8000 });
  const d = days['2026-12-23'];
  assert.deepEqual([d.steps, d.move, d.weight, d.spo2], [9100, 1000, 75, 97]);
  assert.deepEqual([d.asleep, d.deep, d.rem, d.core, d.awake, d.bed, d.wake], [420, 60, 120, 240, 15, -30, 405]);
});
test('turns a workout into a session, with time at each heart rate and a curve', () => {
  const { list, curve } = intake(sent),
    [s] = list;
  assert.deepEqual([s.ty, s.d, s.at, s.s, s.km, s.kcal, s.hr, s.mx], ['Tennis', '2026-12-23', 1145, 5700, 3.22, 800, 131, 142]);
  assert.equal(s.id, 'w' + Date.parse('2026-12-23T19:05:00+05:30') / 1000);
  assert.equal(s.hb[0], 120);
  assert.equal(
    s.hb.slice(1).reduce((a, b) => a + b),
    50 * 60,
  );
  assert.equal(curve[s.id].step, 60);
  assert.equal(curve[s.id].hr[1], 124);
});
test('drops routes, device names and metrics no screen uses', () => {
  const text = JSON.stringify(intake(sent));
  for (const word of ['latitude', '1.5', 'Somebody', 'glucose', 'Outdoor']) assert.ok(!text.includes(word), word);
});
test('reads odd clocks, and survives junk', () => {
  const { days } = intake({
    data: { metrics: [metric('step_count', 'count', ['2026-12-23 7:15:00\u202fPM +05:30', 5], ['nonsense', 9], [null, 1])] },
  });
  assert.deepEqual(days, { '2026-12-23': { steps: 5 } });
  for (const junk of [null, {}, { data: {} }, { data: { workouts: [{ name: 'Tennis' }], metrics: [{ name: 'step_count' }] } }])
    assert.deepEqual(intake(junk), { days: {}, list: [], curve: {} });
});
test('names sports the way the export does', () => {
  const as = name => intake({ data: { workouts: [{ ...court, name }] } }).list[0].ty;
  assert.deepEqual(
    ['Outdoor Run', 'Indoor Cycling', 'Pool Swim', 'Traditional Strength Training', 'High Intensity Interval Training'].map(as),
    ['Running', 'Cycling', 'Swimming', 'TraditionalStrengthTraining', 'HighIntensityIntervalTraining'],
  );
});
test('lets new numbers win, except on a day that may be cut off', () => {
  const old = { days: { '2026-12-22': { steps: 8000, hrv: 60 }, '2026-12-23': { steps: 100 } } },
    { days } = addDays(old, { '2026-12-22': { steps: 20, ex: 5 }, '2026-12-23': { steps: 900 } }, 1);
  assert.deepEqual(days['2026-12-22'], { steps: 8000, ex: 5, hrv: 60 });
  assert.deepEqual(days['2026-12-23'], { steps: 900 });
});
test('keeps one copy of a workout sent twice', () => {
  const once = addWorkouts(undefined, intake(sent), 1),
    twice = addWorkouts(once, intake(sent), 2);
  assert.equal(twice.list.length, 1);
  assert.equal(Object.keys(twice.curve).length, 1);
});
const call = (work, path, { key = KEY, body, method = 'GET' } = {}) =>
  work(
    new Request('https://dashboard.test' + path, {
      method,
      body: body && JSON.stringify(body),
      headers: key ? { authorization: 'Bearer ' + key } : {},
    }),
  );

test('gives nothing away without the right key', async () => {
  delete process.env.DASHBOARD_KEY;
  assert.equal((await call(doc.GET, '/api/doc?n=settings')).status, 503);
  process.env.DASHBOARD_KEY = KEY;
  for (const key of ['', 'x', KEY.slice(0, -1), KEY + 'A']) {
    assert.equal((await call(doc.GET, '/api/doc?n=settings', { key })).status, 401);
    assert.equal((await call(doc.PUT, '/api/doc?n=settings', { key, method: 'PUT', body: {} })).status, 401);
    assert.equal((await call(health.POST, '/api/health', { key, method: 'POST', body: sent })).status, 401);
  }
});
test('saves, reads and deletes a document, and knows only its own names', async () => {
  process.env.DASHBOARD_KEY = KEY;
  assert.equal(await (await call(doc.GET, '/api/doc?n=brief')).json(), null);
  await call(doc.PUT, '/api/doc?n=brief', { method: 'PUT', body: { text: 'hello' } });
  assert.deepEqual(await (await call(doc.GET, '/api/doc?n=brief', { key: 'abcde fghjk mnpqr stvwx' })).json(), { text: 'hello' });
  await call(doc.DELETE, '/api/doc?n=brief', { method: 'DELETE' });
  assert.equal(await (await call(doc.GET, '/api/doc?n=brief')).json(), null);
  for (const n of ['', '../settings', 'other', 'part-x']) assert.equal((await call(doc.GET, '/api/doc?n=' + n)).status, 400);
});
test('shows the public page tennis and nothing else', async () => {
  process.env.DASHBOARD_KEY = KEY;
  const run = { ...court, name: 'Outdoor Run', start: '2026-12-23 07:05:00 +0530', end: '2026-12-23 07:41:00 +0530' };
  const answer = await call(health.POST, '/api/health', { method: 'POST', body: { data: { ...sent.data, workouts: [court, run] } } });
  assert.deepEqual(await answer.json(), { days: 2, workouts: 2 });
  await call(doc.PUT, '/api/doc?n=swing', {
    method: 'PUT',
    body: { at: 1, s: JSON.stringify([{ t: '2026-12-23T19:07', min: 95, shots: 310 }]) },
  });
  const shown = await (await tennis.GET()).json();
  assert.deepEqual(Object.keys(shown), ['at', 'sessions']);
  assert.deepEqual(shown.sessions, [['2026-12-23T19:05', 95, 310, 3.22, 800, 131]]);
  await call(doc.PUT, '/api/doc?n=settings', { method: 'PUT', body: { open: false } });
  assert.deepEqual((await (await tennis.GET()).json()).sessions, []);
});
test('leaves a recording left running off the public page', () => {
  assert.deepEqual(publicRows({ list: [{ ty: 'Tennis', s: 9 * 3600, d: '2026-12-23', at: 1 }] }), []);
});
