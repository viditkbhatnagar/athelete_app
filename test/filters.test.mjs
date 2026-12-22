// Filters: which days, which sessions.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { look, page, summary } from './page.mjs';

/* one session every third day over two years, 50 to 139 minutes long, starting on a Monday */
const sessions = Array.from({ length: 243 }, (_, i) => ({
  ...{ id: 's' + i, ty: i % 9 ? 'Tennis' : 'Running', d: page.isoOf(page.dn('2024-12-23') + i * 3), at: 1140 },
  ...{ s: (50 + ((i * 7) % 90)) * 60, km: 3, hr: 130 },
}));
const D = look(summary({ end: '2026-12-22', days: 730, sessions, col: {} }));
const only = v => [...page.matching(D, D.ses, v)];

test('keeps sessions on the days chosen', () => {
  const weekday = s => (new Date(s.d + 'T00:00:00Z').getUTCDay() + 6) % 7;
  assert.ok(only({ day: 'week' }).every(s => weekday(s) < 5));
  assert.ok(only({ day: 'end' }).every(s => weekday(s) > 4));
  assert.ok(only({ day: 'd2' }).every(s => weekday(s) === 2) && only({ day: 'd2' }).length > 10);
  assert.equal(only({ day: 'week' }).length + only({ day: 'end' }).length, D.ses.length);
});
test('sorts every session into exactly one length', () => {
  const parts = ['60', '90', '120', '999'].map(long => only({ long }).length);
  assert.ok(parts.every(n => n > 0));
  assert.equal(
    parts.reduce((a, b) => a + b),
    D.ses.length,
  );
});
test('keeps one sport', () => {
  assert.ok(only({ sport: 'run' }).every(s => s.ty === 'Running'));
});
test('turns a period into days, and finds the one before it', () => {
  const day = i => page.isoOf(D.s0 + i),
    year = page.spanOf(D, '2025'),
    now = page.spanOf(D, '2026'),
    months = page.spanOf(D, '12'),
    before = span => page.spanBefore(D, span);
  assert.deepEqual([day(year.a), day(year.b)], ['2025-01-01', '2025-12-31']);
  assert.deepEqual([day(now.a), day(now.b)], ['2026-01-01', '2026-12-22']);
  assert.deepEqual([day(before(now).a), day(before(now).b)], ['2025-01-01', '2025-12-22']);
  assert.deepEqual([day(months.a), day(before(months).b)], ['2025-12-23', '2025-12-22']);
  assert.equal(before(year), null); // the year before it isn't covered
  assert.equal(before(page.spanOf(D, 'all')), null);
});
test('splits a stretch into weeks or months without losing a day', () => {
  for (const k of ['all', '12', '3', '2025']) {
    const span = page.spanOf(D, k),
      B = page.buckets(D, span.a, span.b);
    assert.ok(B[0].a <= span.a && B.at(-1).b >= span.b);
    assert.ok(B.every((x, i) => !i || x.a === B[i - 1].b + 1));
  }
});
