// Numbers that arrived by themselves, laid over an export.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { intake } from '../lib/intake.mjs';
import { page, summary } from './page.mjs';
import { sent } from './phone.mjs';

test('lays new days over the export without touching the finished ones', () => {
  const col = { steps: [5, 6, 1], move: [null, 300, 20], moveG: [500, 500, 500] },
    base = summary({ end: '2026-12-22', days: 3, sessions: [{ id: 'w1', ty: 'Tennis', t: 1, d: '2026-12-20', at: 0, s: 60 }], col }),
    { days, list, curve } = intake(sent),
    live = { at: Date.parse('2026-12-23T16:00:00Z'), days: { ...days, '2026-12-20': { steps: 999, move: 250 } }, list, curve },
    d = page.withLive({ ...base, pulled: '2026-12-22T12:00:00Z' }, live, page.dn('2026-12-23'));
  assert.equal(d.end, '2026-12-23');
  assert.deepEqual([...d.col.steps], [5, 6, 8000, 9100]);
  assert.deepEqual([...d.col.move], [250, 300, 20, 1000]);
  assert.deepEqual([...d.col.moveG], [500, 500, 500, 500]);
  assert.equal(d.sessions.length, 2);
  assert.equal(d.pulled, '2026-12-23T16:00:00.000Z');
});

test('counts a watch as worn on a new day only if it measured something', () => {
  const watch = { name: 'Watch', kind: 'watch', n: 9, days: 3, first: '2026-12-20', last: '2026-12-22' },
    base = summary({ end: '2026-12-22', days: 3, sources: [watch] }),
    on = days => page.withLive(base, { at: 1, days, list: [], curve: {} }, page.dn('2026-12-24')).sources[0];
  assert.deepEqual([on({ '2026-12-24': { steps: 50 } }).last, on({ '2026-12-24': { steps: 50 } }).days], ['2026-12-22', 3]);
  assert.deepEqual([on({ '2026-12-24': { hrv: 50 } }).last, on({ '2026-12-24': { hrv: 50 } }).days], ['2026-12-24', 4]);
});
test('ignores days from a clock that runs ahead', () => {
  const d = page.withLive(
    summary({ end: '2026-12-22', days: 3 }),
    { at: 1, days: { '2027-03-01': { steps: 5 } }, list: [], curve: {} },
    page.dn('2026-12-23'),
  );
  assert.equal(d.end, '2026-12-23');
});
