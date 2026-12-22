// How a tennis ball flies: gravity, air drag and the pull of its spin, then the bounce. Metres, seconds, kilometres an hour at the racket.
// The court lies flat on y = 0 with the net at z = 0. He plays from z > 0 and hits toward −z.
export const COURT = { half: 11.885, service: 6.4, single: 4.115, double: 5.485, net: 0.914, post: 1.07 };
/* The fence round the two courts, measured from the middle of the eastern one; the other lies `gap` metres to the west. He plays on the
   western one, by the wall: its middle, `home`, is the middle of everything that is worked out for the players. */
export const YARD = { east: -9.2, west: 23.85, south: -16.9, north: 16.4, gap: 15.24, home: 15.24, high: 2.95 };
/* the net hangs lower in the middle */
export const netAt = x => COURT.net + (COURT.post - COURT.net) * Math.min(1, Math.abs(x) / 6.4);
const MASS = 0.0577,
  R = 0.0335,
  AIR = (0.5 * 1.2 * Math.PI * R * R) / MASS,
  DRAG = 0.53,
  G = 9.81,
  DT = 1 / 240;

/* spin in turns a minute: positive is topspin, negative is slice */
function push(v, rpm) {
  const speed = Math.hypot(v[0], v[1], v[2]) || 1e-6,
    flat = Math.hypot(v[0], v[2]) || 1e-6,
    rim = Math.abs((rpm * 2 * Math.PI * R) / 60),
    lift = rim > 0.5 ? (-Math.sign(rpm) * 1) / (2.1 + speed / rim) : 0, // topspin pulls the ball down
    d = AIR * DRAG * speed,
    l = AIR * lift * speed,
    /* lift acts straight up from the path */
    up = [(-v[0] * v[1]) / flat, flat, (-v[2] * v[1]) / flat];
  return [-d * v[0] + l * up[0], -G - d * v[1] + l * up[1], -d * v[2] + l * up[2]];
}
/* one flight, sampled every 1/240 s, through `bounces` bounces and on until it has gone `more` seconds past the last one */
export function fly(from, v0, rpm, { bounces = 1, more = 1.2, floor = R, wall = 0 } = {}) {
  const path = [from.slice()],
    hits = [];
  let p = from.slice(),
    v = v0.slice(),
    spin = rpm,
    netted = false,
    left = Infinity;
  for (let n = 1; n < 2400 && left > 0; n++) {
    const a = push(v, spin),
      m = [v[0] + (a[0] * DT) / 2, v[1] + (a[1] * DT) / 2, v[2] + (a[2] * DT) / 2],
      b = push(m, spin);
    const was = p[2];
    p = [p[0] + m[0] * DT, p[1] + m[1] * DT, p[2] + m[2] * DT];
    v = [v[0] + b[0] * DT, v[1] + b[1] * DT, v[2] + b[2] * DT];
    if (was * p[2] < 0 && p[1] < netAt(p[0]) + R * 0.4 && Math.abs(p[0]) < 6.4) {
      /* into the net: it drops at its foot */
      p[2] = was;
      v = [v[0] * 0.12, Math.min(0.4, v[1] * 0.2), -v[2] * 0.05];
      spin = 0;
      netted = true;
    }
    if (wall && Math.abs(p[2]) > wall && p[2] * v[2] > 0) v = [v[0] * 0.3, v[1] * 0.5, -v[2] * 0.12];
    if (p[1] < floor && v[1] < 0) {
      p[1] = floor;
      if (hits.length < 12) hits.push({ t: n * DT, at: p.slice(), v: v.slice() });
      /* a hard court gives back about three quarters of the fall; topspin keeps more of the forward speed */
      const keep = Math.min(0.86, 0.63 + Math.max(0, spin) * 0.00005 - Math.min(0, spin) * -0.00001);
      v = [v[0] * keep, -v[1] * (Math.abs(v[1]) < 0.6 ? 0 : 0.76), v[2] * keep];
      spin *= 0.6;
      if (hits.length === bounces) left = more;
    }
    if (left !== Infinity) left -= DT;
    path.push(p.slice());
  }
  return { path, hits, dt: DT, netted, end: (path.length - 1) * DT };
}
export function at(f, t) {
  const x = Math.min(Math.max(0, t / f.dt), f.path.length - 1),
    i = Math.floor(x),
    k = x - i,
    a = f.path[i],
    b = f.path[Math.min(i + 1, f.path.length - 1)];
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
}
/* a ball pushed to the ground from one hand's place and back in it at another, `T` seconds later: where it is after t seconds */
export function dribble(from, to, T) {
  const down = td => {
      const push = (from[1] - R - (G / 2) * td * td) / td;
      return { push, up: 0.75 * (push + G * td) };
    },
    ends = td => R + down(td).up * (T - td) - (G / 2) * (T - td) ** 2;
  let lo = 0.06,
    hi = T - 0.06;
  for (let i = 0; i < 40; i++) {
    const m = (lo + hi) / 2;
    if (ends(m) > to[1]) lo = m;
    else hi = m;
  }
  const { push, up } = down(lo);
  return t => {
    const y = t < lo ? from[1] - push * t - (G / 2) * t * t : R + up * (t - lo) - (G / 2) * (t - lo) ** 2,
      s = t / T;
    return [from[0] + (to[0] - from[0]) * s, Math.max(R, y), from[2] + (to[2] - from[2]) * s];
  };
}
const launch = (kmh, up, dir) => {
  const v = kmh / 3.6;
  return [v * Math.cos(up) * dir[0], v * Math.sin(up), v * Math.cos(up) * dir[1]];
};
/* The launch that lands the ball on a spot: aims along the line to it and raises the ball until it reaches. If the net is in the way,
   the ball is hit with more spin, and only then a little slower. Returns the flight and what it took. */
export function shoot(from, to, kmh, rpm, { clear = 0.12, more = 1.2, lob = false, bounces = 1, wall = 0 } = {}) {
  const dx = to[0] - from[0],
    dz = to[1] - from[2],
    far = Math.hypot(dx, dz),
    dir = [dx / far, dz / far],
    reach = up => {
      const f = fly(from, launch(kmh, up, dir), rpm, { more: 0 }),
        h = f.hits[0]?.at || f.path.at(-1);
      return { f, d: (h[0] - from[0]) * dir[0] + (h[2] - from[2]) * dir[1] };
    };
  for (let tries = 0; tries < 14; tries++) {
    let lo = -0.3,
      hi = lob ? 1.15 : 0.62;
    if (lob) lo = 0.6;
    if (!lob && reach(hi).d < far) {
      kmh *= 1.06;
      continue;
    }
    for (let n = 0; n < 26; n++) {
      const mid = (lo + hi) / 2,
        short = reach(mid).d < far;
      if (short !== lob) lo = mid;
      else hi = mid;
    }
    const up = (lo + hi) / 2,
      f = fly(from, launch(kmh, up, dir), rpm, { more, bounces, wall }),
      over = heightAtNet(f);
    if (tries === 13 || (!f.netted && over != null && over > netAt((from[0] * -to[1] + to[0] * from[2]) / (from[2] - to[1]) || 0) + clear))
      return { ...f, kmh, rpm, up, dir, over };
    if (rpm >= 0 && rpm < 3200 && tries < 8) rpm += 260;
    else kmh *= 0.95;
  }
}
/* the ball's height as it crosses the net, or null if it doesn't before its first bounce */
export function heightAtNet(f) {
  const stop = f.hits[0] ? Math.round(f.hits[0].t / f.dt) : f.path.length;
  for (let i = 1; i < stop; i++) {
    const a = f.path[i - 1],
      b = f.path[i];
    if (a[2] * b[2] <= 0) return a[1] + ((b[1] - a[1]) * a[2]) / (a[2] - b[2] || 1e-9);
  }
  return null;
}
