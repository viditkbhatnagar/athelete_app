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

test('a recording left running counts only its active minutes', () => {
  const night = { ...tennis, s: 15 * 3600, hr: 76, kcal: 3399, hb: beats({ 60: 800, 90: 14, 130: 60, 150: 26 }) },
    D = look(summary({ sessions: [night] }), { hrMax: 190, hrRest: 50 }), // raised means 92 bpm or more here
    s = D.ses[0];
  assert.equal(s.min, 86);
  assert.equal(s.hr, Math.round((130 * 60 + 150 * 26) / 86));
  assert.equal(s.left, 900);
  assert.equal(s.kcal, null);
  assert.equal(s.load, 60 * 1 + 26 * 3); // the hours on the sofa are not zone 1 training
});
test('long sessions that stay hard are left alone', () => {
  const marathon = { ...run, s: 5 * 3600, hb: beats({ 85: 10, 150: 290 }) },
    hike = { ...run, id: 'h', ty: 'Hiking', s: 6 * 3600, hb: beats({ 85: 300, 110: 60 }) },
    D = look(summary({ sessions: [marathon, hike] }), { hrMax: 190, hrRest: 50 });
  assert.deepEqual(
    [...D.ses].map(s => s.min),
    [300, 360],
  );
});
test('a session saved twice counts once', () => {
  const D = look(summary({ sessions: [{ ...tennis, km: undefined }, tennis] }));
  assert.equal(D.ses.length, 1);
  assert.equal(D.ses[0].km, 2.9);
});
test('a false start is not a tennis session', () => {
  const D = look(summary({ sessions: [{ ...tennis, id: 'f', s: 60 }, tennis] }));
  assert.equal(page.onCourt(D).length, 1);
});
