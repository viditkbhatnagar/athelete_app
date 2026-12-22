// From key poses to a pose at any moment: every number runs along a smooth curve through its keys.
import { Matrix4, Quaternion, Vector3 } from 'three';
import { READY, STROKES } from './strokes.js';

const unit = a => {
  const n = Math.hypot(...a) || 1;
  return a.map(x => x / n);
};
/* the racket's turn: its own up axis along the shaft, its own forward (z) out of the forehand side; [right, up, toward the net] → the scene */
export function racketTurn(rk, face) {
  const y = new Vector3(rk[0], rk[1], -rk[2]).normalize(),
    z = new Vector3(face[0], face[1], -face[2]);
  z.addScaledVector(y, -z.dot(y)).normalize();
  return new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(new Vector3().crossVectors(y, z), y, z));
}
/* a pose as one flat row of numbers, so that all of it is smoothed the same way */
export function flat(k) {
  const q = racketTurn(k.rk, k.face);
  return [
    k.h,
    ...k.hip,
    ...k.chest,
    ...k.hand,
    q.x,
    q.y,
    q.z,
    q.w,
    k.grip,
    k.on,
    ...k.left,
    ...unit(k.er),
    ...unit(k.el),
    k.far,
    k.sl,
    k.lg,
    k.lsl ?? 25,
  ];
}
export const read = r => ({
  h: r[0],
  hip: [r[1], r[2], r[3]],
  chest: [r[4], r[5], r[6]],
  hand: [r[7], r[8], r[9]],
  q: new Quaternion(r[10], r[11], r[12], r[13]).normalize(),
  grip: r[14],
  on: Math.min(1, Math.max(0, r[15])),
  left: [r[16], r[17], r[18]],
  er: [r[19], r[20], r[21]],
  el: [r[22], r[23], r[24]],
  far: r[25],
  sl: r[26],
  lg: r[27],
  lsl: r[28],
});

/* the racket's turn over time. A big turn between two keys is cut into small steps along the shortest way first,
   so that the smoothing never has to guess which way round it goes */
class Turns {
  constructor(keys) {
    const t = (this.t = []),
      q = (this.q = []);
    for (const k of keys) {
      const b = new Quaternion(k.v[10], k.v[11], k.v[12], k.v[13]).normalize(),
        a = q.at(-1);
      if (a) {
        const steps = Math.ceil(a.angleTo(b) / 0.7),
          from = t.at(-1);
        for (let i = 1; i < steps; i++) {
          t.push(from + ((k.t - from) * i) / steps);
          q.push(a.clone().slerp(b, i / steps));
        }
      }
      t.push(k.t);
      q.push(b);
    }
    for (let i = 1; i < q.length; i++) if (q[i].dot(q[i - 1]) < 0) q[i].set(-q[i].x, -q[i].y, -q[i].z, -q[i].w); // one turn, two spellings
    this.v = q.map(x => x.toArray());
    this.m = this.v.map((row, i) =>
      row.map((x, k) => {
        if (!i || i === q.length - 1) return 0;
        const a = t[i] - t[i - 1],
          b = t[i + 1] - t[i];
        return (((x - this.v[i - 1][k]) / a) * b + ((this.v[i + 1][k] - x) / b) * a) / (a + b);
      }),
    );
  }
}
/* the value of a smooth curve at one moment */
function follow({ t, v, m }, time) {
  const n = t.length;
  if (time <= t[0]) return v[0];
  if (time >= t[n - 1]) return v[n - 1];
  let lo = 0,
    hi = n - 1;
  while (hi - lo > 1) {
    const c = (lo + hi) >> 1;
    if (t[c] <= time) lo = c;
    else hi = c;
  }
  const d = t[hi] - t[lo],
    s = (time - t[lo]) / d,
    s2 = s * s,
    s3 = s2 * s,
    a = 2 * s3 - 3 * s2 + 1,
    b = (s3 - 2 * s2 + s) * d,
    c = -2 * s3 + 3 * s2,
    e = (s3 - s2) * d;
  return v[lo].map((x, k) => a * x + b * m[lo][k] + c * v[hi][k] + e * m[hi][k]);
}
/* a curve through rows of numbers at uneven times; it never overshoots a key where the direction changes */
export class Curve {
  constructor(keys) {
    this.t = keys.map(k => k.t);
    this.v = keys.map(k => k.v.slice());
    this.turns = new Turns(keys);
    const n = keys.length,
      { t, v } = this;
    this.m = v.map((row, i) =>
      row.map((x, k) => {
        if (i === 0 || i === n - 1) return 0;
        const a = t[i] - t[i - 1],
          b = t[i + 1] - t[i],
          da = (x - v[i - 1][k]) / a,
          db = (v[i + 1][k] - x) / b;
        if (da * db <= 0) return 0;
        const m = (da * b + db * a) / (a + b),
          top = 3 * Math.min(Math.abs(da), Math.abs(db));
        return Math.abs(m) > top ? Math.sign(m) * top : m;
      }),
    );
  }
  at(time) {
    const row = follow(this, time).slice(),
      q = follow(this.turns, time),
      n = Math.hypot(...q);
    for (let k = 0; k < 4; k++) row[10 + k] = q[k] / n;
    return row;
  }
}
/* one stroke on its own, from ready back to ready: for looking at it and for tests */
export function alone(kind) {
  const s = STROKES[kind],
    first = s.keys[0].t,
    last = s.keys.at(-1).t;
  return new Curve([
    { t: Math.min(-s.lead, first - 0.25), v: flat(READY) },
    ...s.keys.map(k => ({ t: k.t, v: flat(k) })),
    { t: last + 0.4, v: flat(READY) },
  ]);
}
