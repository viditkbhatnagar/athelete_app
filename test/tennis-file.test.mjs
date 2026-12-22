// What a public tennis page is allowed to contain.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { summary } from './page.mjs';

test('the public file holds tennis and nothing else', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tennis-')),
    data = summary({
      days: 3,
      col: { hrv: [61, 62, 63], weight: [70.5, null, 70.4], asleep: [411, 422, 433] },
      sessions: [
        { id: 'a', ty: 'Running', d: '2026-12-20', at: 400, s: 1800, km: 5, hr: 151, mx: 171 },
        { id: 'b', ty: 'Tennis', d: '2026-12-21', at: 1145, s: 5400, km: 2.9, kcal: 610, hr: 133, mx: 166, hb: [100, 2700, 2700] },
      ],
      sources: [{ name: 'Asha’s Apple Watch', kind: 'watch' }],
    }),
    copy = path.join(dir, 'copy.json'),
    out = path.join(dir, 'tennis.json');
  fs.writeFileSync(copy, JSON.stringify({ data, swing: null, set: { hrMax: 190 } }));
  execFileSync(process.execPath, ['tools/make-tennis.mjs', copy, '--name', 'Asha', '--out', out], {
    cwd: new URL('..', import.meta.url),
  });
  const file = JSON.parse(fs.readFileSync(out, 'utf8'));
  fs.rmSync(dir, { recursive: true });
  assert.deepEqual(Object.keys(file), ['name', 'end', 'estimate', 'fields', 'sessions']);
  assert.deepEqual(file.sessions, [['2026-12-21T19:05', 90, null, 2.9, 610, 133]]);
});
