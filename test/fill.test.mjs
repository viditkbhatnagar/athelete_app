// Estimates for days whose recordings are gone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { look, page, summary } from './page.mjs';

/* forty recorded sessions from October 2025, one every other day, 80 to 119 minutes long */
const recorded = Array.from({ length: 40 }, (_, i) => ({
  ...{ id: 't' + i, ty: 'Tennis', d: page.isoOf(page.dn('2025-10-02') + i * 2), at: 1140, s: (80 + i) * 60 },
  ...{ km: 3, kcal: 800, hr: 130, mx: 160, shots: 250 + i },
}));
const fill = { from: '2025-09-01', to: '2025-12-20', lo: 90, hi: 110 };
const ex = Array.from({ length: 120 }, () => 95);
const data = (more = {}) => summary({ end: '2025-12-31', days: 120, sessions: recorded, col: { ex }, ...more });

test('fills exactly the days in the range without a recorded session', () => {
  const D = look(data(), {}, [], fill),
    have = new Set(recorded.map(s => s.d));
  assert.equal(D.est.length, 111 - 40);
  assert.ok(D.est.every(s => s.est && !have.has(s.d) && s.d >= fill.from && s.d <= fill.to));
});
test('keeps every estimate inside the limits and the recorded bests', () => {
  for (const s of look(data(), {}, [], fill).est) {
    assert.ok(s.min >= 90 && s.min <= 110);
    assert.ok(s.shots <= 289 && s.km <= 3 && s.kcal <= 800);
  }
});
test('gives the same estimates every time', () => {
  const once = JSON.stringify(look(data(), {}, [], fill).est);
  assert.equal(JSON.stringify(look(data(), {}, [], fill).est), once);
});
test('keeps estimates out of everything that is measured', () => {
  const without = look(data()),
    D = look(data(), {}, [], fill);
  assert.equal(D.ses.length, without.ses.length);
  assert.deepEqual([...D.mins], [...without.mins]);
  assert.deepEqual([...D.fit], [...without.fit]);
});
test('marks days when the watch saw no tennis, and can leave them out', () => {
  const quiet = ex.map((v, i) => (i % 3 ? v : 12)),
    all = look(data({ col: { ex: quiet } }), {}, [], fill).est,
    skipped = look(data({ col: { ex: quiet } }), {}, [], { ...fill, skip: true }).est;
  const doubted = all.filter(s => s.doubt).length;
  assert.ok(doubted > 10);
  assert.equal(skipped.length, all.length - doubted);
});
test('needs enough recorded sessions to borrow from', () => {
  assert.equal(look(data({ sessions: recorded.slice(0, 5) }), {}, [], fill).est.length, 0);
});
