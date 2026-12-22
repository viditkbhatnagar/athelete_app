// Where one player is at any moment of a rally: his path over the court, every footstep, and his pose. All of it is worked out once,
// so any moment can be shown straight away, forward or back. Places are in his own measure; a left-hander is worked out as a mirror image.
import { Quaternion } from 'three';
import { alone, Curve, flat, read } from './motion.js';
import { seeded, SIZE } from './rally.js';
import { BOUNCES, contact, READY, RUN, SPOT, STROKES } from './strokes.js';

const DT = 1 / 120,
  FAST = 4.3, // the quickest he covers ground between shots, in metres a second
  D = Math.PI / 180,
  clamp = (v, a, b) => Math.min(b, Math.max(a, v)),
  mix = (a, b, k) => a + (b - a) * k,
  soft = (a, b, x) => {
    const s = clamp((x - a) / (b - a), 0, 1);
    return s * s * (3 - 2 * s);
  },
  /* a place to his right and ahead, when he has turned left by `yaw` */
  offset = (x, f, yaw) => [x * Math.cos(yaw) - f * Math.sin(yaw), -x * Math.sin(yaw) - f * Math.cos(yaw)];

/* a smooth line through places at given times that never swings past them */
function line(nodes, keys) {
  const n = nodes.length,
    slope = keys.map(k =>
      nodes.map((p, i) => {
        if (!i || i === n - 1) return 0;
        const a = p.t - nodes[i - 1].t,
          b = nodes[i + 1].t - p.t,
          da = (p[k] - nodes[i - 1][k]) / a,
          db = (nodes[i + 1][k] - p[k]) / b;
        if (da * db <= 0) return 0;
        return Math.sign(da) * Math.min(Math.abs((da * b + db * a) / (a + b)), 3 * Math.min(Math.abs(da), Math.abs(db)));
      }),
    );
  let i = 0;
  return t => {
    if (t <= nodes[0].t) return keys.map(k => nodes[0][k]);
    if (t >= nodes[n - 1].t) return keys.map(k => nodes[n - 1][k]);
    if (nodes[i].t > t) i = 0;
    while (nodes[i + 1].t < t) i++;
    const a = nodes[i],
      b = nodes[i + 1],
      d = b.t - a.t,
      s = (t - a.t) / d,
      s2 = s * s,
      s3 = s2 * s;
    return keys.map(
      (k, j) =>
        (2 * s3 - 3 * s2 + 1) * a[k] + (s3 - 2 * s2 + s) * d * slope[j][i] + (3 * s2 - 2 * s3) * b[k] + (s3 - s2) * d * slope[j][i + 1],
    );
  };
}
/* evens a row of samples out over `r` neighbours on each side */
function even(row, r, times = 2) {
  for (let n = 0; n < times; n++) {
    const sum = [0];
    for (const x of row) sum.push(sum.at(-1) + x);
    row = row.map((_, i) => {
      const a = Math.max(0, i - r),
        b = Math.min(row.length - 1, i + r);
      return (sum[b + 1] - sum[a]) / (b - a + 1);
    });
  }
  return row;
}
/* how fast the middle of the strings moves as it meets the ball, in the stroke as drawn */
const drawn = {};
function headSpeed(kind) {
  return (drawn[kind] ??= (() => {
    const c = alone(kind),
      at = t => {
        const p = read(c.at(t)),
          q = p.q;
        /* the shaft: the racket's own up axis */
        return [
          p.hand[0] + SPOT * 2 * (q.x * q.y - q.w * q.z),
          p.hand[1] + SPOT * (1 - 2 * (q.x * q.x + q.z * q.z)),
          p.hand[2] - SPOT * 2 * (q.y * q.z + q.w * q.x),
        ];
      },
      a = at(-0.012),
      b = at(0.004);
    return Math.hypot(...a.map((x, i) => x - b[i])) / 0.016;
  })());
}
/* the swing is quicker the harder the ball goes: the strings must move this fast to send a ball off at that speed */
export const needed = (kmh, coming) => (kmh / 3.6 - 0.4 * coming) / 1.4;

/* turns what the arms do round him, `by` degrees to the left */
function carry(p, by) {
  if (!by) return;
  const a = by * D,
    c = Math.cos(a),
    s = Math.sin(a);
  for (const k of ['hand', 'left', 'er', 'el']) p[k] = [p[k][0] * c - p[k][2] * s, p[k][1], p[k][2] * c + p[k][0] * s];
  p.q.premultiply(new Quaternion(0, Math.sin(a / 2), 0, Math.cos(a / 2)));
}

export class Track {
  constructor(rally, who, { height = SIZE, left = false } = {}) {
    const m = (this.m = left ? -1 : 1),
      end = rally.end + 0.4,
      n = Math.ceil(end / DT) + 1;
    this.k = height / SIZE;
    this.end = end;
    this.n = n;
    const mine = (this.mine = rally.hits
        .map((h, i) => ({ ...h, before: rally.hits[i - 1] }))
        .filter(h => h.who === who)
        .map(h => ({
          ...h,
          ball: [h.at[0] * m, h.at[1], h.at[2]],
          yaw: h.head * m,
          x: h.stand.x * m,
          z: h.stand.z,
          home: h.next && { x: h.next.x * m, z: h.next.z },
        }))),
      from = { x: rally.start[who].x * m, z: rally.start[who].z };
    this.#path(mine, from, rally, who, end);
    this.#feet(mine, end, rally, who);
    this.#height();
    this.#poses(mine, seeded(`${rally.seed ?? ''}${rally.i ?? ''}${who}`));
  }

  #path(mine, from, rally, who, end) {
    const nodes = [],
      heads = [{ t: 0, a: 0 }],
      put = (t, x, z) => {
        while (nodes.length && nodes.at(-1).t > t - 0.04) nodes.pop();
        nodes.push({ t, x, z });
      },
      /* on the way to a place, as far as his legs get him */
      toward = (t, x, z) => {
        const a = nodes.at(-1),
          far = Math.hypot(x - a.x, z - a.z),
          part = Math.min(1, (Math.max(0, t - a.t) * FAST * 0.78) / (far || 1));
        return [mix(a.x, x, part), mix(a.z, z, part)];
      };
    let wait = from;
    if (mine[0]?.kind === 'serve') wait = { x: mine[0].x, z: mine[0].z + 0.12 * this.k };
    put(0, wait.x, wait.z);
    for (const h of mine) {
      const s = STROKES[h.kind];
      if (h.kind === 'serve') {
        put(h.t - 0.95, wait.x, wait.z);
        put(h.t, h.x, h.z);
        put(h.t + 0.36, h.x, h.z - 0.42 * this.k);
        put(h.t + 0.52, h.x, h.z - 0.46 * this.k);
      } else {
        const sent = h.before?.t;
        if (sent != null) {
          const early = nodes.length < 2 ? sent - 0.1 : Math.max(sent - 0.1, nodes.at(-1).t + 0.05),
            [x, z] = toward(early, wait.x, wait.z);
          if (early < h.t - 0.5) put(early, x, z);
          if (sent + 0.16 < h.t - 0.5) put(sent + 0.16, x, z);
        }
        const a = nodes.at(-1),
          arrive = -s.feet.plant[0] - (h.t - a.t < 1 ? 0.12 : 0.04),
          [bx, bz] = offset(clamp((a.x - h.x) * 0.12, -0.14, 0.14), -0.15, h.yaw);
        put(h.t - arrive, h.x + bx * this.k, h.z + bz * this.k);
        put(h.t, h.x, h.z);
        const [fx, fz] = offset(0, 0.1, h.yaw);
        put(h.t + 0.26, h.x + fx, h.z + fz);
      }
      heads.push(
        { t: Math.max(heads.at(-1).t + 0.05, h.t - 0.75), a: 0 },
        { t: h.t - 0.3, a: h.yaw },
        { t: h.t + 0.2, a: h.yaw },
        { t: h.t + 0.6, a: 0 },
      );
      if (h.home) wait = h.home;
    }
    /* after the last ball */
    const last = nodes.at(-1);
    if (who !== rally.hits.at(-1).who) {
      /* the last ball goes past him: he sets off after it */
      const c = rally.chase,
        sent = rally.hits.at(-1).t;
      const [x, z] = toward(sent - 0.05, wait.x, wait.z);
      if (sent - 0.05 > last.t + 0.1) put(sent - 0.05, x, z);
      put(Math.max(nodes.at(-1).t + 0.1, sent + 0.2), nodes.at(-1).x, nodes.at(-1).z);
      const go = Math.max(nodes.at(-1).t + 0.5, c.t - 0.15),
        [gx, gz] = toward(go, mix(nodes.at(-1).x, c.stand.x * this.m, 0.62), mix(nodes.at(-1).z, c.stand.z, 0.62));
      put(go, gx, gz);
    } else {
      const t = Math.min(end, last.t + 1.7),
        [x, z] = toward(t, mix(last.x, wait.x, 0.7), mix(last.z, 12.6, 0.5));
      if (t > last.t + 0.3) put(t, x, z);
    }
    const at = line(nodes, ['x', 'z']),
      turn = line(
        heads.filter((h, i) => !i || h.t > heads[i - 1].t),
        ['a'],
      ),
      X = new Array(this.n),
      Z = new Array(this.n),
      A = new Array(this.n);
    for (let i = 0; i < this.n; i++) {
      [X[i], Z[i]] = at(i * DT);
      [A[i]] = turn(i * DT);
    }
    this.X = even(X, 5);
    this.Z = even(Z, 5);
    this.A = even(A, 6);
    /* evening it out must not move him off the spot where he meets the ball */
    for (const h of mine) {
      const c = Math.round(h.t / DT),
        ex = h.x - this.X[c],
        ez = h.z - this.Z[c],
        ea = h.yaw - this.A[c];
      for (let i = Math.max(0, c - 30); i < Math.min(this.n, c + 30); i++) {
        const w = Math.cos(((i - c) / 30) * (Math.PI / 2)) ** 2;
        this.X[i] += ex * w;
        this.Z[i] += ez * w;
        this.A[i] += ea * w;
      }
    }
    /* which way he faces while he runs: hips turn toward where he is going, unless he is about to hit */
    const V = (this.V = new Array(this.n)),
      T = new Array(this.n),
      W = (this.W = new Array(this.n).fill(0));
    for (const h of mine)
      for (let i = Math.max(0, Math.round((h.t - 0.75) / DT)); i < Math.min(this.n, Math.round((h.t + 0.6) / DT)); i++) {
        const t = i * DT - h.t;
        W[i] = Math.max(W[i], t < 0 ? soft(-0.75, -0.45, t) : 1 - soft(0.25, 0.6, t));
      }
    for (let i = 0; i < this.n; i++) {
      const a = Math.max(0, i - 4),
        b = Math.min(this.n - 1, i + 4),
        vx = (this.X[b] - this.X[a]) / ((b - a) * DT),
        vz = (this.Z[b] - this.Z[a]) / ((b - a) * DT),
        v = Math.hypot(vx, vz),
        way = Math.atan2(-vx, -vz), // to the left is positive, 0 is toward the net
        back = Math.abs(way) > 1.95;
      V[i] = v;
      T[i] = (back ? Math.sign(way) * (Math.PI - Math.abs(way)) * 0.55 : clamp(way, -1.25, 1.25)) * soft(1, 2.8, v) * (1 - W[i]);
    }
    this.T = even(T, 12);
    /* how much he runs rather than waits or hits */
    this.G = even(
      V.map((v, i) => soft(2.3, 3.7, v) * (1 - W[i])),
      14,
    );
  }
  #look(row, t) {
    const x = clamp(t / DT, 0, this.n - 1),
      i = Math.floor(x),
      k = x - i;
    return row[i] + ((row[Math.min(i + 1, this.n - 1)] ?? row[i]) - row[i]) * k;
  }
  root(t) {
    return {
      x: this.#look(this.X, t),
      z: this.#look(this.Z, t),
      yaw: this.#look(this.A, t),
      turn: this.#look(this.T, t),
      v: this.#look(this.V, t),
      w: this.#look(this.W, t),
    };
  }

  /* ---- footsteps: a planted foot never moves; the feet take turns, and both leave the ground in the split step ---- */
  #feet(mine, end, rally, who) {
    const k = this.k,
      plans = (this.plans = { r: [], l: [] }),
      other = f => (f === 'r' ? 'l' : 'r'),
      sideOf = f => (f === 'r' ? 1 : -1),
      down = f => plans[f].at(-1),
      /* where a foot belongs when he is on his way */
      home = (f, t, wide) => {
        const q = this.root(t),
          yaw = q.yaw + q.turn,
          run = soft(1.2, 3.4, q.v),
          [x, z] = offset(sideOf(f) * mix(wide, 0.1, run) * k, 0.05 * k, yaw);
        return { x: q.x + x, z: q.z + z, yaw: yaw - sideOf(f) * mix(0.24, 0.06, run) };
      },
      step = (f, up, land, to, o = {}) => {
        const last = down(f);
        up = Math.max(up, last.t1 + 0.03);
        if (land - up < 0.07) land = up + 0.07;
        plans[f].push({ t0: up, t1: land, heel: 0.1, ...to, ...o });
      },
      /* steps between two times; the last to land is `f`, at the end */
      walk = (a, b, f) => {
        const p = this.root(a),
          q = this.root(b),
          far = Math.hypot(q.x - p.x, q.z - p.z),
          time = b - a;
        if (time < 0.15) return;
        /* the faster he goes, the quicker the steps follow each other */
        const gap = v => clamp(0.36 - 0.05 * v, 0.185, 0.34),
          beats = [0];
        for (let t = a; t < b; t += DT) beats.push(beats.at(-1) + DT / gap(this.root(t).v));
        let n = Math.round(beats.at(-1));
        if (far < 0.2) n = 0;
        else if (far < 0.5) n = Math.min(n, 2);
        for (let i = n - 1, at = 0; i >= 0; i--) {
          const g = i % 2 ? other(f) : f,
            want = (beats.at(-1) * (n - i)) / n;
          while (at < beats.length - 1 && beats[at] < want) at++;
          const t = i ? Math.min(b, a + at * DT) : b,
            v = this.root(t).v;
          step(g, t - Math.min(0.3, gap(v) * 1.4), t, home(g, Math.min(end, t + 0.09), 0.24), { run: v });
        }
      };
    for (const f of ['r', 'l']) {
      const h = mine[0];
      if (h?.kind === 'serve') {
        const [x, z] = offset(STROKES.serve.feet[f][0] * k, STROKES.serve.feet[f][1] * k, 0);
        plans[f].push({ t0: -1, t1: -0.5, x: this.X[0] + x, z: this.Z[0] + z, yaw: STROKES.serve.feet[f][2] * D, heel: 0 });
      } else plans[f].push({ t0: -1, t1: -0.5, heel: 0.1, ...home(f, 0, 0.3) });
    }
    const split = (t, a) => {
        /* a small hop as the other player hits */
        if (t - 0.15 < a) return false;
        for (const f of ['r', 'l']) step(f, t - 0.13, t + 0.07, home(f, t + 0.1, 0.34), { hop: 0.045, heel: 0.16 });
        return true;
      },
      free = () => Math.max(down('r').t1, down('l').t1);
    let after = 0;
    for (const h of mine) {
      const S = STROKES[h.kind].feet,
        T = h.t;
      if (S.stay) {
        const [lx, lz] = offset(-0.08 * k, 0.05 * k, 0),
          [rx, rz] = offset(0.17 * k, 0.12 * k, 0),
          a = this.root(T + 0.36);
        step(
          'l',
          T + S.jump[0],
          T + S.jump[1],
          { x: this.root(T + S.jump[1]).x + lx, z: this.root(T + S.jump[1]).z + lz - 0.3 * k, yaw: -18 * D },
          { hop: S.jump[2], heel: 0 },
        );
        step('r', T + S.jump[0] + 0.02, T + 0.42, { x: a.x + rx, z: a.z + rz, yaw: -14 * D }, { hop: 0.12, kick: 1 });
        after = T + 0.42;
        continue;
      }
      const sent = h.before?.t ?? null;
      if (sent != null) {
        const f = down('r').t1 < down('l').t1 ? 'r' : 'l';
        walk(after, sent - 0.14, other(f));
        split(sent, after);
      }
      const one = S.first,
        two = other(one),
        t1 = T + S.plant[0],
        t2 = T + S.plant[1],
        spot = f => {
          const [x, z] = offset(S[f][0] * k, S[f][1] * k, h.yaw);
          return { x: h.x + x, z: h.z + z, yaw: S[f][2] * D + h.yaw };
        };
      walk(Math.max(free(), (sent ?? 0) + 0.1), t1 - 0.16, two);
      step(one, t1 - 0.27, t1, spot(one), { heel: 0, set: 1 });
      step(two, Math.max(t2 - 0.3, t1 - 0.02), t2, spot(two), { heel: 0, set: 1 });
      if (S.jump)
        for (const f of [two, one])
          step(
            f,
            T + S.jump[0],
            T + (f === one ? S.land : S.jump[1]),
            { ...spot(f), z: spot(f).z - 0.18 * k },
            { hop: S.jump[2], heel: 0 },
          );
      else {
        const b = S.after,
          land = T + 0.46;
        /* the back foot swings through */
        step(b, T + 0.17, land, home(b, Math.min(end, land + 0.1), 0.27), { hop: 0.05 });
      }
      after = T + 0.46;
    }
    if (who !== rally.hits.at(-1).who) {
      const t = rally.hits.at(-1).t;
      walk(after, t - 0.14, down('r').t1 < down('l').t1 ? 'l' : 'r');
      split(t, after);
      after = t + 0.12;
    }
    walk(after, end - 0.05, down('r').t1 < down('l').t1 ? 'l' : 'r');
    /* the back foot turns on its toes as he swings through */
    this.pivots = mine
      .filter(h => !STROKES[h.kind].feet.stay && /^(fore|back)hand$/.test(h.kind))
      .map(h => ({ t: h.t, f: STROKES[h.kind].feet.first }));
  }
  foot(f, t) {
    const plan = this.plans[f];
    let i = plan.length - 1;
    while (i > 0 && plan[i].t0 > t) i--;
    const p = plan[i],
      from = plan[i - 1],
      then = plan[i + 1];
    if (from && t < p.t1) {
      const s = (t - p.t0) / (p.t1 - p.t0),
        e = s * s * s * (s * (6 * s - 15) + 10),
        run = p.run || 0,
        high = p.hop ?? 0.045 + 0.018 * run;
      let yaw = p.yaw - from.yaw;
      return {
        x: mix(from.x, p.x, e),
        z: mix(from.z, p.z, e),
        y: high * Math.sin(Math.PI * s) * this.k,
        yaw: from.yaw + yaw * e,
        heel:
          0.42 * (1 - s) ** 2 +
          (p.kick ? 1.05 : Math.min(0.85, 0.16 + 0.17 * run)) * Math.sin(Math.PI * Math.min(1, s * 1.12)) ** 2 +
          p.heel * s * s,
        air: Math.sin(Math.PI * s),
      };
    }
    let heel = p.heel || 0,
      yaw = p.yaw;
    if (then) heel = mix(heel, 0.42, soft(then.t0 - 0.1, then.t0, t));
    for (const v of this.pivots)
      if (v.f === f && t > v.t - 0.1 && t < v.t + 0.3 && p.set) {
        const s = soft(-0.1, 0.13, t - v.t);
        heel = Math.max(heel, 0.75 * s);
        yaw = mix(yaw, yaw * 0.45, s);
      }
    return { x: p.x, z: p.z, y: 0, yaw, heel, air: 0 };
  }

  /* how high his hips can be so that both feet reach the ground, and how high a jump or a hop takes them */
  #height() {
    const k = this.k,
      cap = new Array(this.n),
      lift = new Array(this.n).fill(0);
    for (let i = 0; i < this.n; i++) {
      const t = i * DT,
        q = this.root(t);
      cap[i] = 2;
      for (const f of ['r', 'l']) {
        const p = this.foot(f, t),
          [hx, hz] = offset((f === 'r' ? 0.115 : -0.115) * k, 0, q.yaw + q.turn),
          [tx, tz] = offset(0, 0.138 * k, p.yaw),
          far = Math.hypot(p.x - tx - q.x - hx, p.z - tz - q.z - hz);
        if (p.air < 0.55)
          cap[i] = Math.min(cap[i], Math.sqrt(Math.max(0.12, 0.94 ** 2 * k * k - Math.max(0, far - 0.06 * k) ** 2)) + (0.15 + p.y) * k);
      }
    }
    const both = [];
    for (const a of this.plans.r)
      for (const b of this.plans.l)
        if (a.hop && b.hop && Math.abs(a.t0 - b.t0) < 0.05) both.push([Math.max(a.t0, b.t0), Math.min(a.t1, b.t1), Math.max(a.hop, b.hop)]);
    for (const [a, b, h] of both)
      for (let i = Math.ceil(a / DT); i * DT < b && i < this.n; i++) {
        const s = (i * DT - a) / (b - a);
        lift[i] = 4 * s * (1 - s) * h * k * 0.8;
      }
    /* he sinks into a long stride and rises out of it, never in a jolt */
    const low = cap.map((_, i) => {
      let m = 9;
      for (let j = Math.max(0, i - 8); j <= Math.min(cap.length - 1, i + 8); j++) m = Math.min(m, cap[j]);
      return clamp(m, 0.8 * k, 1.02 * k);
    });
    this.cap = even(low, 9, 3);
    this.lift = even(lift, 3);
  }

  /* ---- the poses ---- */
  #poses(mine, rnd) {
    const k = this.k,
      keys = [],
      ready = flat(READY),
      put = (t, v, room = 0.05) => {
        if (keys.length && t < keys.at(-1).t + room) return;
        keys.push({ t, v });
      };
    this.swing = [];
    this.palm = mine[0]?.kind === 'serve' ? mine[0].t : null; // his hand is over the ball while he bounces it
    if (mine[0]?.kind !== 'serve') put(0, ready);
    for (const h of mine) {
      const s = STROKES[h.kind],
        c = contact(h.kind),
        up = h.ball[1] / k - c[1],
        coming = h.before ? speedAt(h.before.flight, h.t - h.before.t) : 0,
        quick = clamp(headSpeed(h.kind) / Math.max(5, needed(h.kmh, coming)), 0.5, 1.3),
        when = t => t * mix(quick, 1, soft(0.1, 0.5, Math.abs(t))),
        /* no two swings are quite the same: how big, how high, how low he sits, how high he finishes. None of it at the moment of contact */
        v = Array.from({ length: 9 }, () => clamp(rnd.around(0, 0.5), -1, 1)),
        much = h.kind === 'serve' ? 0.45 : 1,
        vary = key => {
          const a = much * soft(0.06, 0.34, -key.t) * soft(-1.7, -1.1, key.t),
            b = much * soft(0.07, 0.24, key.t),
            shift = (p, d) => p.map((x, i) => x + d[i]);
          if (!a && !b) return key;
          /* the arms go round with the chest */
          const extra = 0.07 * v[0] * a * key.chest[0] + 6 * v[4] * b,
            c = Math.cos(extra * D),
            z = Math.sin(extra * D),
            round = p => [p[0] * c - p[2] * z, p[1], p[2] * c + p[0] * z];
          return {
            ...key,
            h: key.h - 0.022 * Math.abs(v[3]) * a - 0.012 * v[6] * b,
            chest: [key.chest[0] + extra, key.chest[1] + 2.5 * v[1] * a + 3 * v[5] * b, key.chest[2] + 2 * v[7] * (a + b)],
            hip: [key.hip[0] + extra * 0.6, key.hip[1], key.hip[2]],
            hand: shift(round(key.hand), [0.02 * v[2] * a, 0.045 * v[1] * a + 0.045 * v[5] * b, 0.02 * v[7] * a + 0.02 * v[6] * b]),
            rk: round(key.rk),
            face: round(key.face),
            er: round(key.er),
            el: round(key.el),
            left:
              key.on > 0.5
                ? round(key.left)
                : shift(round(key.left), [0.04 * v[8] * (a + b), 0.05 * v[6] * (a + b), 0.03 * v[2] * (a + b)]),
          };
        };
      this.swing.push({ t: h.t, quick, kind: h.kind });
      const first = s.keys[0].t;
      if (first > -2) put(h.t + first - 0.28, ready);
      for (const drawn of s.keys) {
        const key = vary(drawn),
          w = key.t < 0 ? Math.exp(-((key.t / 0.3) ** 2)) : Math.exp(-((key.t / 0.17) ** 2)),
          low = Math.min(0, up) * w,
          high = Math.max(0, up) * w;
        put(
          h.t + when(key.t),
          flat({
            ...key,
            h: key.h + low * 0.42 + Math.min(0.05, high * 0.15),
            chest: [key.chest[0], key.chest[1] - low * 32, key.chest[2]],
            hip: [key.hip[0], key.hip[1] - low * 14, key.hip[2]],
            hand: [key.hand[0], key.hand[1] + up * w, key.hand[2]],
            left: key.on > 0.5 ? key.left : [key.left[0], key.left[1] + up * w * 0.4, key.left[2]],
          }),
          0.008,
        );
      }
      put(h.t + s.keys.at(-1).t + 0.38, ready);
    }
    if (keys.length < 2) put(this.end, ready);
    this.curve = new Curve(keys);
    this.run = flat(RUN);
  }

  /* everything about him at one moment, in his own measure */
  state(t) {
    const q = this.root(t),
      k = this.k,
      r = this.foot('r', t),
      l = this.foot('l', t),
      beat = r.air - l.air,
      go = this.#look(this.G, t);
    const p = read(this.curve.at(t)),
      pace = Math.min(1, q.v / 3.5),
      rest = 1 - Math.min(1, q.v + q.w),
      free = 1 - q.w,
      extra = (q.turn / D) * 0.5; // how much further his chest is turned because of the way he runs
    p.hip = [p.hip[0] + (q.turn / D) * 0.9 - beat * 5 * pace, p.hip[1] + 3 * pace * free, p.hip[2] - beat * 2.5 * pace];
    p.chest = [p.chest[0] + extra + beat * 6 * pace * free, p.chest[1] + 5 * pace * free, p.chest[2]];
    /* arms and racket turn with the chest */
    carry(p, extra);
    if (go > 0.001) {
      const run = read(this.run);
      run.hand[2] -= beat * 0.13;
      run.left[2] += beat * 0.16;
      carry(run, p.chest[0]);
      for (const k of ['hand', 'left', 'er', 'el']) p[k] = p[k].map((x, i) => mix(x, run[k][i], go));
      for (const k of ['h', 'grip', 'on', 'far', 'sl', 'lg']) p[k] = mix(p[k], run[k], go);
      p.q.slerp(run.q, go);
    }
    p.hand[1] += 0.006 * Math.sin(t * 2.1) * rest;
    /* he breathes, and waits on springy legs, shifting his weight from foot to foot */
    p.chest[1] += 0.9 * Math.sin(t * 2.7) * (0.35 + 0.65 * rest);
    const wait = rest * rest * (this.palm == null || t > this.palm ? 1 : 0),
      spring = 0.013 * Math.sin(t * 12.4) * wait,
      over = 0.018 * Math.sin(t * 3.1) * wait;
    p.hip[2] += 1.6 * Math.sin(t * 3.1) * wait;
    q.x += over * k * Math.cos(q.yaw);
    const high = Math.min(p.h * k + spring * k, this.#look(this.cap, t)) + this.#look(this.lift, t) + 0.012 * Math.abs(beat) * pace * k,
      since = this.palm == null ? 9 : t - this.palm,
      down =
        since > 0
          ? 0
          : soft(BOUNCES[0][0] - 0.8, BOUNCES[0][0] - 0.3, since) * (1 - soft(BOUNCES[1][1] + 0.05, BOUNCES[1][1] + 0.4, since));
    /* the strings are where the ball is when they meet, to the millimetre */
    let fix = [0, 0, 0];
    for (const h of this.mine)
      if (Math.abs(t - h.t) < 0.3) {
        const w = Math.exp(-(((t - h.t) / 0.09) ** 2)),
          e = this.#miss(h);
        fix = fix.map((x, i) => x + e[i] * w);
      }
    return { ...q, y: high, pose: p, feet: { r, l }, fix, k, down };
  }
  /* how far the strings would be from the ball */
  #miss(h) {
    return (h.miss ??= (() => {
      const p = read(this.curve.at(h.t)),
        q = p.q,
        a = [
          p.hand[0] + SPOT * 2 * (q.x * q.y - q.w * q.z),
          p.hand[1] + SPOT * (1 - 2 * (q.x * q.x + q.z * q.z)),
          p.hand[2] - SPOT * 2 * (q.y * q.z + q.w * q.x),
        ].map(x => x * this.k),
        g = this.root(h.t),
        [x, z] = offset(a[0], a[2], g.yaw);
      return [h.ball[0] - g.x - x, h.ball[1] - a[1], h.ball[2] - g.z - z];
    })());
  }
}
function speedAt(f, t) {
  const i = clamp(Math.round(t / f.dt), 1, f.path.length - 1),
    a = f.path[i - 1],
    b = f.path[i];
  return Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / f.dt;
}
