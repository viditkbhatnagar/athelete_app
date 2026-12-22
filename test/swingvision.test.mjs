// Reading a copied SwingVision profile page. The player and the numbers are made up; the layout is the site's.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { look, page, summary } from './page.mjs';

const session = (head, stats, shots) => `${head}
Rally

Asha Rao
${stats}${shots ? `\n${shots}\nshots hit` : ''}
Op
Opponent
0%
shots in`;
const PAGE = [
  'HOW-TO\nFAQ\nAsha Rao\nUSER\n@asharao\n26y 4.0 NTRPa few seconds ago\nMy Sessions',
  session('2 hours ago|1:30', '3.1 km|600 calories|126 bpm', '301'),
  session('Dec 20, 2026 at 07:05 PM|0:01', '2.6 km|1,025 calories|141 bpm', '1,204'),
  session('Dec 18, 2026 at 06:45 AM|1:26', '1.6 mi|580 calories|133 bpm', '287'),
  session('Dec 12, 2026 at 12:10 PM|1:05', '2.2 km|480 calories|129 bpm', '215'),
  session('Dec 4, 2026 at 07:00 PM|1:47', ''),
  'Copyright © 2026 SwingVision Inc.',
].join('\n');
const now = new Date(2026, 11, 22, 21, 20);
const rows = page.readSwing(PAGE, now);
const plain = v => JSON.parse(JSON.stringify(v)); // out of the page's own world, so deepEqual can compare

test('finds each session with a shot count, and nothing else on the page', () => {
  assert.deepEqual(plain(rows.map(r => [r.t, r.min, r.shots, r.km, r.kcal, r.hr])), [
    ['2026-12-22T19:20', 90, 301, 3.1, 600, 126],
    ['2026-12-20T19:05', 1, 1204, 2.6, 1025, 141],
    ['2026-12-18T06:45', 86, 287, 2.57, 580, 133],
    ['2026-12-12T12:10', 65, 215, 2.2, 480, 129],
  ]);
  assert.equal(page.readSwing('nothing here').length, 0);
});
test('a second paste updates what is there and adds the rest', () => {
  const later = PAGE.replace('2 hours ago', 'Dec 22, 2026 at 07:05 PM').replace('Dec 12, 2026 at 12:10 PM', 'Dec 11, 2026 at 07:10 PM'),
    all = page.mergeSwing(rows, page.readSwing(later, now));
  assert.deepEqual(plain(all.map(r => r.t)), [
    '2026-12-11T19:10',
    '2026-12-12T12:10',
    '2026-12-18T06:45',
    '2026-12-20T19:05',
    '2026-12-22T19:05',
  ]);
  assert.ok(!all.at(-1).about);
});
test('shots land on the session that started at the same time', () => {
  const at = (id, d, min, s = 5400) => ({ id, ty: 'Tennis', d, at: min, s, km: 2.5, hr: 130, mx: 160 }),
    data = summary({
      end: '2026-12-22',
      sessions: [at('a', '2026-12-18', 6 * 60 + 44), at('b', '2026-12-20', 19 * 60 + 6), at('c', '2026-12-20', 21 * 60)],
    }),
    D = look(data, {}, rows);
  assert.equal(D.byId.get('a').shots, 287);
  assert.equal(D.byId.get('b').shots, 1204);
  assert.equal(D.byId.get('c').shots, null);
  assert.equal(page.perHour(D.byId.get('b')), 803); // from the watch's 90 minutes, not SwingVision's 1
});
test('a session Apple Health is missing joins as its own', () => {
  const D = look(summary({ end: '2026-12-22' }), {}, rows),
    only = D.ses.filter(s => s.sv);
  assert.deepEqual(plain(only.map(s => [s.d, s.min, s.shots])), [
    ['2026-12-12', 65, 215],
    ['2026-12-18', 86, 287],
    ['2026-12-22', 90, 301],
  ]); // the one-minute line has no length to trust, so it waits for the watch
  assert.equal(D.mins[D.L], 90);
});
