// The tables people can take away.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { page, summary } from './page.mjs';

test('makes a table with one row a day', () => {
  const D = page.derive(summary({ end: '2026-12-22', days: 3, col: { hrv: [60, null, 71] } }), page.BLANK),
    rows = page.daysCsv(D).trim().split('\n');
  assert.equal(rows.length, 4);
  assert.match(rows[0], /^date,tennis_minutes,.*hrv_ms/);
  assert.match(rows[3], /^2026-12-22,0,.*,71$/);
});
