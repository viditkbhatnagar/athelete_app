// The replay's own maths: the shots of a session, how the ball flies, and how a player gets to it.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Solver, V } from '../src/replay/body.js';
import { advise, explain } from '../src/replay/coach.js';
import { filmList, relive } from '../src/replay/film.js';
import { at, COURT, dribble, fly, heightAtNet, netAt, shoot } from '../src/replay/flight.js';
import { lightOf, sunAt } from '../src/replay/light.js';
import { play, share, shotList, USUAL } from '../src/replay/rally.js';
import { BOUNCES, contact, SPOT, STROKES } from '../src/replay/strokes.js';
import { Track } from '../src/replay/track.js';
import { page } from '../tools/page.mjs';

const evening = { id: '2026-01-05T1100', shots: 342, min: 97 },
  list = shotList(evening),
  rallies = [0, 6, 11, 14, 20].map(i => play(list, i, { height: 1.8 })),
  close = (a, b, by, what) => assert.ok(Math.abs(a - b) <= by, `${what}: ${a} is not within ${by} of ${b}`);

test('a session has exactly its own number of shots, divided up as set', () => {
  for (const n of [1, 2, 5, 40, 342, 525, 1200]) {
    const l = shotList({ id: 'a', shots: n, min: 90 });
    assert.equal(l.shots.length, n);
    assert.equal(
      l.rallies.reduce((a, r) => a + r.n, 0),
      n,
    );
    const want = share(n, USUAL.mix),
      got = {};
    for (const s of l.shots) got[s.kind] = (got[s.kind] || 0) + 1;
    for (const k in want) assert.equal(got[k] || 0, want[k], `${n} shots: ${k}`);
  }
});
test('the same session always replays the same way, another one differently', () => {
  assert.deepEqual(shotList(evening).shots, list.shots);
  assert.notDeepEqual(shotList({ ...evening, id: 'other' }).shots.slice(0, 20), list.shots.slice(0, 20));
});
test('shots stay inside the session, in order, and a serve opens its rally', () => {
  let last = 0;
  for (const s of list.shots) {
    assert.ok(s.at >= last && s.at <= evening.min * 60, `shot ${s.n} at ${s.at}`);
    last = s.at;
    const first = list.rallies[s.rally].from === s.n - 1;
    assert.equal(s.kind === 'serve', first && list.rallies[s.rally].opens === 'me');
  }
});
test('his own shares and speeds are used', () => {
  const l = shotList(evening, { mix: { forehand: 0, backhand: 100 }, kmh: { backhand: 60 } });
  assert.ok(l.shots.every(s => s.kind === 'backhand'));
  close(l.shots.reduce((a, s) => a + s.kmh, 0) / l.shots.length, 60, 2, 'average speed');
});

test('players change ends after the first game, then after every second one', () => {
  const games = [];
  for (const r of list.rallies) {
    if (r.opens === 'feed') assert.equal(r.end, 0);
    else assert.equal((games[r.game] ??= r.end), r.end, 'an end is kept for the whole game');
  }
  assert.ok(games.length > 6);
  games.forEach((end, g) => assert.equal(end, Math.ceil(g / 2) % 2, `game ${g + 1}`));
});

test('a ball bounced before the serve goes to the ground and back into the hand', () => {
  for (const [a, b] of BOUNCES) {
    const way = dribble([0, 0.86, 12], [0.1, 0.92, 11.9], b - a),
      ys = Array.from({ length: 101 }, (_, i) => way(((b - a) * i) / 100)[1]);
    close(ys[0], 0.86, 1e-6, 'leaves the hand');
    close(ys.at(-1), 0.92, 0.005, 'is back');
    close(Math.min(...ys), 0.0335, 0.03, 'touches the ground');
    assert.ok(ys.every(y => y >= 0.0335));
  }
});
test('a dropped ball falls and bounces as a tennis ball does', () => {
  const f = fly([0, 2.54, 5], [0, 0, 0], 0, { more: 1 });
  close(f.hits[0].t, Math.sqrt((2 * 2.5) / 9.81), 0.03, 'time to the ground');
  const top = Math.max(...f.path.slice(Math.round(f.hits[0].t / f.dt) + 2).map(p => p[1]));
  close(top, 1.4, 0.12, 'height after the bounce'); // the rules of tennis ask for 1.35 to 1.47 m
});
test('a ball leaves at the speed it is given, clears the net and lands where it is aimed', () => {
  for (const [kmh, rpm, to] of [
    [100, 2200, [2, -9.5]],
    [70, 1500, [0, -8]],
    [72, -1800, [1, -9]],
    [130, 2400, [-3, -10.5]],
  ]) {
    const f = shoot([0.8, 1, 12.6], to, kmh, rpm),
      a = f.path[0],
      b = f.path[1];
    close((Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / f.dt) * 3.6, kmh, 1.5, 'speed off the racket');
    assert.ok(heightAtNet(f) > netAt(0), 'over the net');
    close(f.hits[0].at[0], to[0], 0.1, 'across');
    close(f.hits[0].at[2], to[1], 0.1, 'along');
  }
});
test('topspin dips and slice floats', () => {
  const v = [0, 5, -24],
    far = rpm => -fly([0, 1, 12], v, rpm, { more: 0 }).hits[0].at[2];
  assert.ok(far(2500) < far(0) && far(0) < far(-1800));
});
test('a ball into the net stays on its own side', () => {
  const f = fly([0, 1, 12], [0, 0, -25], 0, { more: 1 });
  assert.ok(f.netted);
  assert.ok(f.path.every(p => p[2] > -0.1));
});

test('in a rally the players take turns and every ball is met where it is', () => {
  for (const r of rallies) {
    r.hits.forEach((h, i) => {
      const before = r.hits[i - 1];
      assert.ok(!h.flight.netted, 'over the net');
      if (h.shot) close(h.kmh, list.shots[h.shot - 1].kmh, 4, `speed of shot ${h.shot}`);
      if (!before) return;
      assert.notEqual(before.who, h.who);
      const p = at(before.flight, h.t - before.t); // the other player's measure is turned round
      close(-p[0], h.at[0], 0.02, 'across');
      close(p[1], h.at[1], 0.02, 'height');
      close(-p[2], h.at[2], 0.02, 'depth');
    });
    const mine = r.hits.filter(h => h.who === 'me');
    assert.equal(mine.length, list.rallies[r.i].n);
    for (const h of mine) assert.ok(Math.abs(h.to[0]) <= COURT.single && -h.to[1] <= COURT.half, 'in the singles court');
  }
});

/* where the middle of the strings is, in the player's own measure */
const strings = s => V(0, SPOT, 0).applyQuaternion(s.rq).add(s.hand);
for (const left of [false, true])
  test(`the strings meet the ball, ${left ? 'left' : 'right'}-handed`, () => {
    const r = play(list, 14, { height: 1.8, left }),
      t = new Track(r, 'me', { height: 1.8, left });
    for (const h of r.hits.filter(h => h.who === 'me')) {
      const p = strings(t.state(h.t));
      close(p.x * (left ? -1 : 1), h.at[0], 0.01, 'across');
      close(p.y, h.at[1], 0.01, 'height');
      close(p.z, h.at[2], 0.01, 'depth');
    }
  });
test('planted feet do not slide, and nobody runs faster than a person', () => {
  for (const r of rallies)
    for (const who of ['me', 'opp']) {
      const t = new Track(r, who, { height: 1.8 });
      assert.ok(Math.max(...t.V) < 7, `${Math.max(...t.V).toFixed(1)} m/s`);
      let was;
      for (let x = 0; x < r.end; x += 1 / 60) {
        const s = t.state(x);
        assert.ok(s.y > 0.6 && s.y < 1.35, `hips at ${s.y.toFixed(2)} m`);
        /* a recorded player may drag a toe; nobody's foot shoots over the ground, and outside a recording it stands still */
        const inside = t.mine.some(h => h.win && x > h.win.a - 0.02 && x < h.win.b + 0.02);
        if (was)
          for (const f of ['r', 'l'])
            if (s.feet[f].y < 0.004 && was.feet[f].y < 0.004) {
              const v = Math.hypot(s.feet[f].x - was.feet[f].x, s.feet[f].z - was.feet[f].z) * 60;
              assert.ok(v < (inside ? 7 : 1.6), `a planted foot moved at ${v.toFixed(1)} m/s, ${who} at ${x.toFixed(2)} s`);
            }
        was = s;
      }
    }
});
test('every stroke has a contact in front of the player', () => {
  for (const k in STROKES) assert.ok(contact(k)[2] > 0.2, k);
});

/* the whole body of a player at one moment */
const body = JSON.parse(readFileSync(new URL('../public/replay/player.json', import.meta.url), 'utf8')),
  D = Math.PI / 180;
function bones(solver, s) {
  const shaft = V(0, 1, 0).applyQuaternion(s.rq),
    face = V(0, 0, 1).applyQuaternion(s.rq),
    foot = f => ({ at: V(f.x, f.y, f.z), yaw: f.yaw, heel: f.heel }),
    r = solver.holding('r', s.hand, shaft, face, s.grip * D, s.sl * D),
    l = solver.holding('l', s.hand.clone().addScaledVector(shaft, s.far), shaft, face.clone().negate(), s.lg * D, s.lsl * D),
    out = solver.solve({
      ...{ pelvis: s.pelvis, hips: s.hips, chest: s.chest, sh: s.sh, knee: s.knee, look: V(0, 1.2, -6) },
      r: { ...r, grip: 1, pole: s.er },
      l: { wrist: s.left.clone().lerp(l.wrist, s.on), q: l.q, on: s.on, grip: 0.5, pole: s.el, down: s.down },
      feet: { r: foot(s.feet.r), l: foot(s.feet.l) },
    });
  return n => out[solver.names.indexOf(n)].p;
}
test('no arm folds up or jumps, and no foot leaves its leg, in rebuilt and in filmed rallies', () => {
  const film = filmList(),
    filmedRallies = film.rallies.map((_, i) => relive(film, i, { height: 1.83 }));
  for (const [r, who, height] of [
    ...rallies.map(r => [r, 'me', 1.8]),
    ...filmedRallies.flatMap(r => [
      [r, 'me', 1.83],
      [r, 'opp', 1.85],
    ]),
  ]) {
    const t = new Track(r, who, { height }),
      solver = new Solver(body, height);
    let was;
    for (let x = 0; x < r.end; x += 1 / 60) {
      const at = bones(solver, t.state(x)),
        a = at('upperarm_r'),
        b = at('lowerarm_r'),
        c = at('hand_r'),
        gap = a.distanceTo(c);
      assert.ok(gap > 0.1, `${r.seed} ${r.i}, ${who} at ${x.toFixed(2)} s: the wrist is ${gap.toFixed(2)} m from the shoulder`);
      if (was) {
        const v = b.distanceTo(was) * 60;
        assert.ok(v < 17, `${r.seed} ${r.i}, ${who} at ${x.toFixed(2)} s: the elbow moves at ${v.toFixed(0)} m/s`);
      }
      was = b.clone();
      for (const f of ['r', 'l']) {
        const leg = at(`thigh_${f}`).distanceTo(at(`foot_${f}`));
        assert.ok(
          leg < 1.02 * height * 0.5 && leg > 0.25,
          `${r.seed} ${r.i}, ${who} at ${x.toFixed(2)} s: a leg is ${leg.toFixed(2)} m long`,
        );
      }
    }
  }
});

test('in doubles the ball goes across the court, past the two at the net, and they keep to their half', () => {
  const four = shotList(evening, { doubles: true });
  for (const i of [0, 6, 11, 14, 20, 33]) {
    const r = play(four, i, { height: 1.83 }),
      at = Object.fromEntries(['me', 'opp', 'mate', 'two'].map(w => [w, new Track(r, w, { height: 1.83 })])),
      half = Math.sign(at.mate.root(0).x);
    for (const h of r.hits) {
      const land = h.flight.hits[0]?.at;
      assert.ok(
        land && Math.abs(land[0]) <= COURT.double && -land[2] <= COURT.half + 0.05 && land[2] < 0,
        `rally ${i}: in the doubles court`,
      );
      const w = h.who === 'me' ? 'two' : 'mate';
      for (let k = 0; k < h.flight.path.length && h.t + k * h.flight.dt < r.end; k += 4) {
        const p = h.flight.path[k],
          m = at[w].root(h.t + k * h.flight.dt);
        if (p[1] < 2.2) assert.ok(Math.hypot(p[0] + m.x, p[2] + m.z) > 0.45, `rally ${i}: a ball through the player at the net`);
      }
    }
    for (const w of ['mate', 'two'])
      for (let t = 0; t < r.end; t += 0.1) {
        const p = at[w].root(t);
        assert.ok(p.x * half > 1 && p.z > 2 && p.z < 7, `rally ${i}, ${w}: ${p.x.toFixed(1)}, ${p.z.toFixed(1)}`);
      }
  }
});

/* ---- the rallies read from his video ---- */
test('a filmed rally joins up: every ball gets to where the next one is met', () => {
  const film = filmList();
  assert.equal(film.shots.length, 78);
  film.rallies.forEach((_, i) => {
    const r = relive(film, i, { height: 1.83 });
    r.hits.forEach((h, k) => {
      assert.ok(h.flight.path.every(p => p.every(Number.isFinite)));
      const then = r.hits[k + 1];
      if (!then) return;
      const p = h.flight.path[Math.min(h.flight.path.length - 1, Math.round((then.t - h.t) * 240))];
      close(-p[0], then.at[0], 0.06, `rally ${i}, hit ${k}: across`);
      close(p[1], then.at[1], 0.06, `rally ${i}, hit ${k}: height`);
      close(-p[2], then.at[2], 0.06, `rally ${i}, hit ${k}: depth`);
    });
  });
});
test('the coach answers every filmed ball, and its best choice is never worse than what he played', () => {
  const film = filmList();
  let n = 0;
  film.rallies.forEach((_, i) => {
    const r = relive(film, i, { height: 1.83 }),
      who = { me: new Track(r, 'me', { height: 1.83 }), opp: new Track(r, 'opp', { height: 1.85 }) };
    r.hits.forEach((h, k) => {
      const a = advise(r, k, (w, t) => who[w].root(t));
      if (h.who !== 'me' || h.feed || !k) return assert.equal(a, null);
      n++;
      for (const o of [a.best, ...(a.played ? [a.played] : [])]) {
        for (const p of [o.in, o.net, o.long, o.wide, o.win]) assert.ok(p >= 0 && p <= 1);
        close(o.in + o.net + o.long + o.wide, 1, 1e-9, 'all tries');
      }
      assert.ok(a.best.in > 0.5, 'nobody is told to play a ball that misses more often than not');
      assert.ok(!a.played || a.gain > -0.06, `shot ${h.shot}: ${a.gain}`);
      const x = explain(a);
      assert.ok(x.why.length && x.needed && !/NaN|undefined/.test(JSON.stringify(x)), JSON.stringify(x));
    });
  });
  assert.equal(n, 67);
});
test('the light follows the real sun', () => {
  const noon = sunAt(12.3, 5),
    winter = sunAt(12.3, 11);
  assert.ok(noon.high > 80 && winter.high > 34 && winter.high < 42, `${noon.high.toFixed(0)} and ${winter.high.toFixed(0)} degrees`);
  assert.ok(winter.z < -0.7, 'in the south at noon');
  assert.ok(sunAt(8, 11).x < -0.6 && sunAt(16.5, 11).x > 0.6, 'up in the east, down in the west');
  assert.ok(sunAt(18.9, 5).high > 0 && sunAt(17.8, 11).high < 0, 'later sunsets in June than in December');
  assert.equal(lightOf(19.1, 11), lightOf(19.9, 11), 'full night is always the same');
  assert.notEqual(lightOf(17, 3), lightOf(18.5, 3));
});

test('the player model is complete', () => {
  const head = JSON.parse(readFileSync(new URL('../public/replay/player.json', import.meta.url), 'utf8')),
    size = Buffer.from(head.data, 'base64').length;
  assert.equal(head.bones.length, 52);
  assert.deepEqual(head.parts.map(p => p.n).sort(), ['brows', 'eyes', 'hair', 'hair2', 'lashes', 'shirt', 'shoes', 'shorts', 'skin']);
  for (const p of head.parts) assert.ok(p.idx[0] + p.idx[1] * 2 <= size, p.n);
});
test('any tennis session can be replayed, and nothing else', () => {
  assert.ok(page.canPlay({ g: 'tennis', min: 90, shots: 12 }));
  assert.ok(page.canPlay({ g: 'tennis', min: 90, shots: null }));
  assert.ok(!page.canPlay({ g: 'tennis', min: 2 }));
  assert.ok(!page.canPlay({ g: 'run', min: 90 }));
  assert.ok(!page.canPlay(undefined));
});
