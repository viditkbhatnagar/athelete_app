// The sums behind the screens.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { look, page, summary } from './page.mjs';

const run = { id: 'r', ty: 'Running', d: '2026-12-20', at: 420, s: 1800, km: 5, hr: 150, mx: 170 };
const tennis = { id: 't', ty: 'Tennis', d: '2026-12-21', at: 1140, s: 5400, km: 2.9, hr: 130, mx: 160 };
/* a session's heart rate as the reader stores it: the lowest beat, then the seconds spent at each beat from there up */
const beats = minutesAt => {
  const all = Object.keys(minutesAt).map(Number),
    low = Math.min(...all);
  return [low, ...Array.from({ length: Math.max(...all) - low + 1 }, (_, i) => (minutesAt[low + i] || 0) * 60)];
};

test('zones follow heart rate reserve', () => {
  const D = look(summary(), { hrMax: 190, hrRest: 50 });
  assert.deepEqual([...D.lim], [134, 148, 162, 176]);
});
test('load is minutes times zone', () => {
  const D = look(summary({ sessions: [{ ...run, s: 1200, hb: beats({ 140: 10, 150: 10 }) }] }), { hrMax: 190, hrRest: 50 });
  assert.equal(D.ses[0].load, 10 * 2 + 10 * 3); // ten minutes in zone 2, ten in zone 3
});
test('tennis is its own sport, with a distance but no pace', () => {
  const D = look(summary({ sessions: [run, tennis] }));
  assert.equal(D.byId.get('t').g, 'tennis');
  assert.equal(page.effort(D.byId.get('t')), null);
  assert.equal(page.effort(D.byId.get('r')), '6:00 /km');
});
