// Strokes of real players, recorded with motion-capture cameras and fitted to the avatar: where hips, chest, shoulders, arms, racket, knees
// and feet are, a hundred times a second. 0 is the moment the strings meet the ball. Where they come from is in public/replay/CREDITS.md.
//
// Places are metres for someone 1.88 m tall: x to his right, y up, z back from the net, from the ground under his hips at the hit.
import { Euler, Quaternion, Vector3 } from 'three';
import packed from './takes.json' with { type: 'json' };
import { contact as drawn, SPOT } from './strokes.js';

const W = 49, // numbers in a row
  D = 180 / Math.PI,
  clamp = (v, a, b) => Math.min(b, Math.max(a, v)),
  half = a => a - Math.round(a / 2 / Math.PI) * 2 * Math.PI;
/* turned to the left, leaning forward and to his right, in degrees: what `torso` in body.js makes a turn from */
const angles = q => {
  const e = new Euler().setFromQuaternion(q, 'YXZ');
  return [half(e.y - Math.PI) * D, e.x * D, e.z * D];
};

export class Take {
  constructor(kind, raw) {
    const bytes = Uint8Array.from(atob(raw.data), c => c.charCodeAt(0)),
      whole = new Int16Array(bytes.buffer);
    Object.assign(this, { kind, ...raw, data: null });
    this.v = Float32Array.from(whole, x => x / 4096);
    this.to = this.from + (this.count - 1) * this.dt;
    const k = this.at(0);
    this.root = [k.p.x, k.p.z];
    const s = new Vector3(0, SPOT, 0).applyQuaternion(k.rq).add(k.hand);
    /* where the ball is met: to his right, up, and toward the net */
    this.hit = [s.x - k.p.x, s.y, k.p.z - s.z];
    this.plants = { r: this.#down(32), l: this.#down(37) };
  }
  /* one row at any time between the first and the last, along a smooth curve */
  row(t) {
    const { v, count } = this,
      x = clamp((t - this.from) / this.dt, 0, count - 1),
      i = Math.min(count - 2, Math.floor(x)),
      s = x - i,
      a = Math.max(0, i - 1) * W,
      b = i * W,
      c = (i + 1) * W,
      d = Math.min(count - 1, i + 2) * W,
      out = new Array(W);
    for (let k = 0; k < W; k++) {
      const p = v[b + k],
        q = v[c + k],
        m = (q - v[a + k]) / 2,
        n = (v[d + k] - p) / 2;
      out[k] = p + s * (m + s * (3 * (q - p) - 2 * m - n + s * (2 * (p - q) + m + n)));
    }
    return out;
  }
  at(t) {
    const r = this.row(t),
      v = i => new Vector3(r[i], r[i + 1], r[i + 2]),
      q = i => new Quaternion(r[i], r[i + 1], r[i + 2], r[i + 3]).normalize(),
      foot = i => ({ x: r[i], y: Math.max(0, r[i + 1]), z: r[i + 2], yaw: r[i + 3], heel: r[i + 4] }),
      p = v(0),
      from = i => v(i).add(new Vector3(p.x, 0, p.z));
    return {
      p,
      hips: q(3),
      chest: q(7),
      sh: { r: [r[11], r[12]], l: [r[13], r[14]] },
      hand: from(15),
      rq: q(18),
      er: v(22).normalize(),
      left: from(25),
      on: clamp(r[28], 0, 1),
      el: v(29).normalize(),
      feet: { r: foot(32), l: foot(37) },
      knee: { r: v(42).normalize(), l: v(45).normalize() },
      far: r[48],
    };
  }
  /* the same moment as one of the poses that are drawn by hand in strokes.js */
  pose(t) {
    const k = this.at(t),
      rel = p => [p.x - k.p.x, p.y, k.p.z - p.z],
      way = v => [v.x, v.y, -v.z];
    return {
      h: k.p.y,
      hip: angles(k.hips),
      chest: angles(k.chest),
      hand: rel(k.hand),
      rk: way(new Vector3(0, 1, 0).applyQuaternion(k.rq)),
      face: way(new Vector3(0, 0, 1).applyQuaternion(k.rq)),
      grip: this.grip,
      on: k.on,
      left: rel(k.left),
      er: way(k.er),
      el: way(k.el),
      far: k.far,
      sl: this.sl,
      lg: this.lg,
    };
  }
  /* when and where a foot stands still on the ground: [{a, b, x, z, yaw}] */
  #down(col) {
    const { v, count, dt } = this,
      still = Array.from({ length: count }, (_, i) => {
        const p = Math.max(0, i - 2) * W + col,
          q = Math.min(count - 1, i + 2) * W + col,
          fast = Math.hypot(v[q] - v[p], v[q + 2] - v[p + 2]) / (((q - p) / W) * dt);
        return v[i * W + col + 1] < 0.035 && fast < 0.42;
      }),
      out = [];
    for (let i = 0; i < count; i++) {
      if (!still[i]) continue;
      let j = i;
      while (j + 1 < count && (still[j + 1] || still[j + 2] || still[j + 3])) j++;
      if (j - i > 4 || i === 0 || j === count - 1) {
        const m = ((i + j) >> 1) * W + col;
        out.push({ a: this.from + i * dt, b: this.from + j * dt, x: v[m], z: v[m + 2], yaw: v[m + 3] });
      }
      i = j;
    }
    return out;
  }
}
export const TAKES = Object.fromEntries(Object.entries(packed.kinds).map(([k, list]) => [k, list.map(x => new Take(k, x))]));

/* the strokes to choose from: his own, filmed, where there are any; `feed` is the one for a ball he drops himself */
const pool = (kind, own) => (own && TAKES[`own_${kind}`]?.filter(x => !/feed/.test(x.n))) || TAKES[kind];

/* where the ball is met: to his right, up, and toward the net from the ground under his hips */
const usual = {};
export function contact(kind, take, own) {
  if (take) return take.hit;
  const all = pool(kind, own);
  return all ? (usual[kind + !!own] ??= [0, 1, 2].map(i => all.reduce((s, x) => s + x.hit[i], 0) / all.length)) : drawn(kind);
}
/* the racket speed that sends a ball off at `kmh` when it comes in at `coming` metres a second */
export const needed = (kmh, coming) => (kmh / 3.6 - 0.36 * coming) / 1.36 / 0.95;
/* the recorded stroke that suits a ball at this height and speed best; `rnd` keeps it from always being the same one */
export function choose(kind, high, kmh, coming, rnd, own) {
  const want = needed(kmh, coming);
  let best;
  for (const x of pool(kind, own) || []) {
    const bad = Math.abs(high - x.hit[1]) * 3 + Math.abs(Math.log(want / x.peak)) * 0.6 + rnd() * 0.5;
    if (!best || bad < best.bad) best = { bad, x };
  }
  return best?.x ?? null;
}
