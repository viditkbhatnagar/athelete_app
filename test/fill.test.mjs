// Setup > Tennis history: every day in a stretch counts as a tennis day.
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
const added = D => D.ses.filter(s => s.est);

test('adds a session on every day of the stretch that has none', () => {
  const D = look(data(), {}, [], fill),
    have = new Set(recorded.map(s => s.d));
  assert.equal(added(D).length, 111 - 40);
  assert.ok(added(D).every(s => !have.has(s.d) && s.d >= fill.from && s.d <= fill.to));
  assert.equal(D.ses.length, 111);
});
test('keeps every added session inside the limits and the recorded bests', () => {
  for (const s of added(look(data(), {}, [], fill))) {
    assert.ok(s.min >= 90 && s.min <= 110);
    assert.ok(s.shots <= 289 && s.km <= 3 && s.kcal <= 800);
  }
});
test('gives the same days every time', () => {
  const once = JSON.stringify(added(look(data(), {}, [], fill)));
  assert.equal(JSON.stringify(added(look(data(), {}, [], fill))), once);
});
test('makes room for days before the first reading, without moving the readings', () => {
  const D = look(data(), {}, [], { ...fill, from: '2025-08-01' }),
    plain = look(data());
  assert.equal(D.d.start, '2025-08-01');
  assert.equal(D.on[0].length, 1);
  assert.equal(D.at('ex', 0), null);
  assert.equal(D.at('ex', page.dn('2025-10-02') - D.s0), 95);
  assert.equal(D.began, plain.s0);
});
test('leaves days with little movement out when asked', () => {
  const quiet = ex.map((v, i) => (i % 3 ? v : 12)),
    all = added(look(data({ col: { ex: quiet } }), {}, [], fill)),
    skipped = added(look(data({ col: { ex: quiet } }), {}, [], { ...fill, skip: true }));
  const doubted = all.filter(s => s.doubt).length;
  assert.ok(doubted > 10);
  assert.equal(skipped.length, all.length - doubted);
});
test('needs enough recorded sessions to borrow from', () => {
  assert.equal(added(look(data({ sessions: recorded.slice(0, 5) }), {}, [], fill)).length, 0);
});
test('says in the tables which rows were recorded', () => {
  const D = look(data(), {}, [], fill),
    rows = page.sessionsCsv(page.onCourt(D)).trim().split('\n').slice(1);
  assert.equal(rows.filter(r => r.includes(',estimated,')).length, 71);
  assert.equal(rows.filter(r => r.includes('recorded, Apple Watch')).length, 40);
  const days = page.daysCsv(D).trim().split('\n').slice(1);
  assert.equal(days.filter(r => r.includes(',estimated,')).length, 71);
  assert.equal(days.filter(r => r.includes(',recorded,')).length, 40);
});
