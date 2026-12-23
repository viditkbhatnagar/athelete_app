// The shot coach. For any ball he met it plays every sensible answer many times over, each time a little differently, as a real arm would,
// and counts: how often does it go in, how far does it make the other player run, and where does it leave him? The answer that wins most
// points is set beside the one he played, with the reasons in figures.
//
// It is a model's advice, not a measurement. How much his shots scatter and how fast people run are taken from what is usual for a
// club player, and the ball flies by the same rules as in flight.js.
import { COURT, netAt } from './flight.js';
import { SIZE } from './rally.js';

const G = 9.81,
  R = 0.0335,
  AIR = (0.5 * 1.2 * Math.PI * R * R) / 0.0577,
  DT = 1 / 120,
  D = Math.PI / 180,
  clamp = (v, a, b) => Math.min(b, Math.max(a, v)),
  mix = (a, b, k) => a + (b - a) * k;

/* what the model takes for granted */
export const MODEL = {
  aside: 3.0, // degrees his shots scatter to either side
  up: 1.7, // degrees they scatter up and down
  pace: 0.055, // and how much their speed varies
  react: 0.3, // seconds before anyone starts to run
  run: 4.2, // metres a second, a club player at full stretch
  reach: 0.95, // metres an arm and a racket add
  kmh: { forehand: 79, backhand: 78 }, // the usual speed of his filmed strokes
  tries: 240,
  depths: [4.5, 5.5, 6.5, 7.5, 8.5, 9.5, 10.5], // metres past the net; every drive is tried at each of them, so that depth is chosen and not taken for granted
  /* what a rally ball is worth to him once the other player has reached it: an even ball, and what is added or lost when he had to run for
     it, when it landed short, when it leaves himself out of place, and when it hangs in the air */
  worth: { even: 0.57, press: 0.26, short: 0.15, late: 0.13, slow: 0.13 },
};

/* the same spread of tries for every choice, so that two choices differ by themselves and not by luck */
const draws = n => {
  const halton = (i, b) => {
      let f = 1,
        r = 0;
      for (; i > 0; i = Math.floor(i / b)) r += (f /= b) * (i % b);
      return r;
    },
    bell = p => {
      /* the number of standard deviations that leaves p below it (Acklam's middle part is enough here) */
      const q = p - 0.5,
        r = q * q,
        a = [-39.6968302866538, 220.946098424521, -275.928510446969, 138.357751867269, -30.6647980661472, 2.50662827745924],
        b = [-54.4760987982241, 161.585836858041, -155.698979859887, 66.8013118877197, -13.2806815528857];
      return (
        ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) /
        (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1)
      );
    };
  return Array.from({ length: n }, (_, i) => [2, 3, 5].map(b => clamp(bell(clamp(halton(i + 1, b), 0.025, 0.975)), -2.3, 2.3)));
};
let TRIES = draws(MODEL.tries);
export const setTries = n => (TRIES = draws((MODEL.tries = n)));

/* one ball from p with speed v: where it goes, and how hard it is for someone waiting at `foe` to get there */
function ball(p, vx, vy, vz, rpm, foe) {
  let [x, y, z] = p,
    spin = rpm,
    t = 0,
    over = null,
    land = null,
    need = 99,
    meet = null;
  while (t < 5) {
    const s = Math.hypot(vx, vy, vz) || 1e-6,
      f = Math.hypot(vx, vz) || 1e-6,
      rim = Math.abs((spin * 2 * Math.PI * R) / 60),
      lift = rim > 0.5 ? -Math.sign(spin) / (2.1 + s / rim) : 0,
      d = AIR * 0.53 * s,
      l = AIR * lift * s,
      ax = -d * vx - (l * vx * vy) / f,
      ay = -G - d * vy + l * f,
      az = -d * vz - (l * vz * vy) / f,
      was = z;
    x += vx * DT + 0.5 * ax * DT * DT;
    y += vy * DT + 0.5 * ay * DT * DT;
    z += vz * DT + 0.5 * az * DT * DT;
    vx += ax * DT;
    vy += ay * DT;
    vz += az * DT;
    t += DT;
    if (over == null && was > 0 && z <= 0) {
      over = y - netAt(x);
      if (over < 0.02 && Math.abs(x) < 6.4) return { over, land: null, netted: true };
    }
    if (y < R && vy < 0) {
      if (land) break;
      land = { x, z, t };
      if (over == null) return { over: -1, land: null, netted: true };
      const keep = Math.min(0.86, 0.63 + Math.max(0, spin) * 0.00005 - Math.min(0, spin) * -0.00001);
      y = R;
      vx *= keep;
      vz *= keep;
      vy *= -0.76;
      spin *= 0.6;
      if (!foe) return { over, land, v: [vx, vy, vz] };
    } else if (land && y > 0.3 && y < 2.1 && t > MODEL.react + 0.05) {
      const go = Math.max(0, Math.hypot(x - foe.x, z - foe.z) - MODEL.reach) / (t - MODEL.react);
      if (go < need) ((need = go), (meet = { x, y, z, t }));
    }
    if (z < -17.5) break;
  }
  return { over, land, need, meet };
}
/* the speed and lift that bring a ball from p down on a place, over the net; null when that can't be done */
function launch(p, to, kmh, rpm, lob) {
  const dx = to[0] - p[0],
    dz = to[1] - p[2],
    far = Math.hypot(dx, dz),
    v = kmh / 3.6,
    go = up => ball(p, (v * Math.cos(up) * dx) / far, v * Math.sin(up), (v * Math.cos(up) * dz) / far, rpm),
    dist = b => (b.land ? Math.hypot(b.land.x - p[0], b.land.z - p[2]) : b.netted ? p[2] * 0.6 : 40);
  let lo = lob ? 0.62 : -0.12,
    hi = lob ? 1.25 : 0.62;
  if (!lob && dist(go(hi)) < far) return null;
  for (let i = 0; i < 17; i++) {
    const m = (lo + hi) / 2;
    if (dist(go(m)) < far !== !!lob) lo = m;
    else hi = m;
  }
  const up = (lo + hi) / 2,
    b = go(up);
  return b.netted ? null : { up, side: Math.atan2(dx, -dz), kmh, rpm, over: b.over };
}

/* how much harder than an easy one a ball is to play: its height, the run to it, its pace */
export function strain({ p, came, run, time, rising = 0 }, height) {
  const h = p[1] * (SIZE / height),
    pace = Math.max(0, run - 0.4) / Math.max(0.25, time - MODEL.react - 0.15);
  return {
    height: 1 + 0.95 * Math.max(0, 0.72 - h) + 0.75 * Math.max(0, h - 1.25),
    run: 1 + 0.17 * Math.max(0, pace - 1.8),
    pace: 1 + 0.011 * Math.max(0, came * 3.6 - 34) + 0.05 * Math.max(0, rising - 1.5),
    speed: pace,
  };
}
const total = s => s.height * s.run * s.pace;

/* a stroke played over and over. `s`: {up, side, kmh, rpm}; foe: where the other player waits. Everything seen from his side */
function worth(p, s, hard, foe, me, part = 1) {
  const W = MODEL.worth;
  let ins = 0,
    net = 0,
    long = 0,
    wide = 0,
    won = 0,
    run = 0,
    got = 0,
    deep = 0;
  const X = [],
    Z = [];
  const n = Math.round(MODEL.tries / part);
  for (const [a, b, c] of TRIES.slice(0, n)) {
    const up = s.up + a * MODEL.up * D * hard,
      side = s.side + b * MODEL.aside * D * hard,
      v = (s.kmh / 3.6) * (1 + c * MODEL.pace * hard),
      o = ball(p, v * Math.cos(up) * Math.sin(side), v * Math.sin(up), -v * Math.cos(up) * Math.cos(side), s.rpm, foe);
    if (o.netted) {
      net++;
      continue;
    }
    if (o.land) (X.push(o.land.x), Z.push(o.land.z));
    if (!o.land || o.land.z < -COURT.half - R) {
      long++;
      continue;
    }
    if (Math.abs(o.land.x) > COURT.single + R) {
      wide++;
      continue;
    }
    ins++;
    deep += -o.land.z;
    /* does the other player get there, and in what state? */
    const need = o.meet ? o.need : 9,
      there = 1 / (1 + Math.exp((need - MODEL.run) / 0.42)),
      press = clamp(need / MODEL.run, 0, 1.15),
      short = clamp((COURT.half + o.land.z - 3.2) / 4.2, 0, 1), // a ball that lands short can be attacked
      /* where he should be waiting then, and whether he can get there before the reply comes */
      home = o.meet ? -o.meet.x * 0.17 : 0,
      late = clamp((Math.abs(me.x - home) / ((o.meet?.t ?? 1.4) + 0.75) / 3.4 - 0.3) / 0.7, 0, 1),
      /* a ball that hangs in the air gives the other side time to choose; a quick one takes it away */
      slow = clamp(((o.meet?.t ?? 1.5) - 1.55) / 1.1, -0.4, 1),
      then = clamp(W.even + W.press * (press - 0.18) - W.short * short * (1 - press * 0.7) - W.late * late - W.slow * slow, 0.08, 0.92);
    won += (1 - there) * 0.97 + there * then;
    run += Math.max(0, o.meet ? Math.hypot(o.meet.x - foe.x, o.meet.z - foe.z) - MODEL.reach : 6);
    got++;
  }
  const about = l => {
      const m = l.reduce((x, y) => x + y, 0) / (l.length || 1);
      return [m, Math.sqrt(l.reduce((x, y) => x + (y - m) ** 2, 0) / (l.length || 1))];
    },
    [mx, sx] = about(X),
    [mz, sz] = about(Z);
  return {
    spread: { x: mx, z: mz, sx, sz },
    in: ins / n,
    net: net / n,
    long: long / n,
    wide: wide / n,
    win: won / n,
    run: got ? run / got : 0,
    deep: ins ? deep / ins : 0,
  };
}

/* what he could do with a ball: where to, and in what way */
const AIMS = {
    cross: 'cross-court',
    middle: 'to the middle',
    line: 'down the line',
    angle: 'short and wide, cross-court',
  },
  WAYS = {
    drive: { pace: 1, rpm: 1500 },
    high: { pace: 0.94, rpm: 2100, word: 'with height' },
    firm: { pace: 1.14, rpm: 1500, word: 'firm' },
    slice: { pace: 0.76, rpm: -1600, word: 'sliced' },
    lob: { pace: 0.78, rpm: 900, word: 'as a lob' },
  };
export const nameOf = o => {
  if (o.way === 'lob') return 'a deep lob';
  const deep = o.aim !== 'angle' && o.deep > 8.2 ? 'deep ' : '',
    w = WAYS[o.way].word;
  return `${deep}${AIMS[o.aim]}${w ? ', ' + w : ''}`;
};
function choices(p, kind, base, hard) {
  const across = kind === 'backhand' ? 1 : -1, // a right-hander's forehand goes to his left when it goes across
    out = [];
  for (const [aim, x, z, ways] of [
    ['cross', across * 2.75, -9.5, ['drive', 'high', 'firm']],
    ['middle', 0, -9.8, ['drive', 'high', 'slice']],
    ['line', -across * 2.75, -9.3, ['drive', 'high', 'firm']],
    ['angle', across * 3.2, -5.6, ['drive']],
    ['cross', across * 2.2, -10.2, ['lob']],
  ])
    for (const way of ways)
      for (const at of aim !== 'angle' && way !== 'lob' ? MODEL.depths.map(d => -d) : [z]) {
        if (aim === 'angle' && p[2] > 12.6) continue;
        if (way === 'firm' && (hard.height > 1.12 || hard.run > 1.08)) continue; // not from the shoulder, the shoelaces or on the run
        const w = WAYS[way],
          s = launch(p, [x, at], base * w.pace * (aim === 'angle' ? 0.84 : 1), w.rpm, way === 'lob');
        if (s) out.push({ aim, way, to: [x, at], ...s });
      }
  return out;
}

const flip = p => [-p[0], p[1], -p[2]];
/* where a ball that he plays from p with this launch would go, for the picture */
export const pathOf = (p, s, fly) => {
  const v = s.kmh / 3.6;
  return fly(p, [v * Math.cos(s.up) * Math.sin(s.side), v * Math.sin(s.up), -v * Math.cos(s.up) * Math.cos(s.side)], s.rpm, { more: 0.5 });
};

/* plan: a rally from rally.js or film.js; k: which hit; at(who, t): where a player stands then, in his own measure.
   Returns null for a serve or a ball he fed himself */
export function advise(plan, k, at, { height = 1.83 } = {}) {
  const h = plan.hits[k],
    before = plan.hits[k - 1];
  if (!before || h.who !== 'me' || h.kind === 'serve' || h.feed) return null;
  const p = h.at,
    kind = h.kind === 'backhand' || h.kind === 'slice' || h.kind === 'backvolley' ? 'backhand' : 'forehand',
    f = before.flight,
    pos = t => flip(f.path[clamp(Math.round(t / f.dt), 0, f.path.length - 1)]),
    vel = t => {
      const a = pos(t - 1 / 60),
        b = pos(t);
      return a.map((v, i) => (b[i] - v) * 60);
    },
    T = h.t - before.t,
    then = at('me', before.t),
    foe = (t => {
      const o = at('opp', t);
      return { x: -o.x, z: -o.z };
    })(h.t),
    bounce = f.hits[0]?.t ?? null,
    side = kind === 'forehand' ? 1 : -1,
    spot = q => ({ x: q[0] - side * 0.85 * (height / SIZE), z: q[2] + 0.45 }),
    ballAt = t => {
      const q = pos(t),
        v = vel(t),
        s = spot(q);
      return { p: q, came: Math.hypot(...v), rising: v[1], time: t, run: Math.hypot(s.x - then.x, s.z - then.z) };
    },
    base = MODEL.kmh[kind],
    now = { ...ballAt(T), p },
    hard = strain(now, height),
    me = spot(p),
    test = (o, part) => ({
      ...o,
      ...worth(p, o, total(hard) * (o.way === 'firm' ? 1.3 : o.way === 'slice' ? 0.9 : o.way === 'high' ? 0.94 : 1), foe, me, part),
    }),
    /* what he played */
    v0 = h.flight.path.length > 2 ? h.flight.path[1].map((v, i) => (v - h.flight.path[0][i]) / h.flight.dt) : [0, 5, -20],
    fast = Math.hypot(...v0),
    land = h.flight.hits[0]?.at,
    far = land && land[2] < 0 ? land[0] : 0,
    aim = Math.abs(far) < 1.35 ? 'middle' : far * side < 0 ? 'cross' : 'line',
    played =
      h.open === 2
        ? null
        : test({
            up: Math.asin(clamp(v0[1] / fast, -1, 1)),
            side: Math.atan2(v0[0], -v0[2]),
            kmh: fast * 3.6,
            rpm: h.rpm ?? 1400,
            aim,
            way: 'drive',
            land: land ? [land[0], land[2]] : null,
          }),
    /* first the best depth for each target and way, on a quarter of the tries; then those in full */
    tried = choices(p, kind, base, hard).map(o => test(o, 4)),
    all = Object.values(
      tried.reduce((m, o) => {
        const k = o.aim + o.way;
        if (!m[k] || o.win > m[k].win) m[k] = o;
        return m;
      }, {}),
    ).map(o => test(o));
  if (!all.length) return null;
  all.sort((a, b) => b.win - a.win);
  const best = all[0];
  /* and what if he had met the ball at another moment of the same flight? */
  let when = null;
  if (bounce != null && T > bounce + 0.15) {
    const say = t => {
        const b = ballAt(t),
          s = strain(b, height);
        if (s.speed > 3.7 || b.p[1] < 0.55 || b.p[1] > 1.4 || p[2] - b.p[2] > 3.2) return null;
        const o = launch(b.p, best.to, best.kmh, best.rpm, best.way === 'lob');
        return o && { t, ...b, ...worth(b.p, o, total(s) * (t - bounce < 0.16 ? 1.25 : 1), foe, spot(b.p), 2), hard: s };
      },
      here = worth(p, best, total(hard), foe, me, 2).win;
    for (let t = Math.max(bounce + 0.1, T - 0.5); t < Math.min(T + 0.25, f.path.length * f.dt - 0.05); t += 0.04) {
      if (Math.abs(t - T) < 0.09) continue;
      const o = say(t);
      if (o && (!when || o.win > when.win)) when = o;
    }
    if (when) when = when.win > here + 0.022 ? { ...when, gain: when.win - here, sooner: T - when.t, nearer: p[2] - when.p[2] } : null;
  }
  return {
    kind,
    p,
    came: now.came * 3.6,
    run: now.run,
    time: T,
    hard,
    foe,
    played,
    best,
    all,
    tried,
    when,
    gain: played ? best.win - played.win : null,
    bounce: bounce == null ? null : flip(f.hits[0].at),
  };
}

/* ---- the same in words ---- */
const m1 = v => (Math.round(v * 10) / 10).toFixed(1),
  pc = v => `${Math.round(v * 100)}%`,
  up1 = s => s[0].toUpperCase() + s.slice(1),
  deg = v => Math.round((v * 180) / Math.PI),
  sideways = v => (Math.abs(deg(v)) < 1 ? 'straight' : `${Math.abs(deg(v))}° ${v < 0 ? 'left' : 'right'}`);
const CAUSE = {
  net: 'yours is caught by the net more often',
  long: 'yours flies long more often',
  wide: 'yours misses the sideline more often',
};
export function explain(a, height = 1.83) {
  const { played, best, when } = a,
    stroke = a.kind,
    deep = played?.land && played.land[1] < 0 ? -played.land[1] : null,
    fine = !!played && a.gain < 0.03,
    name = o => (o.way === 'lob' ? `a deep lob with the ${stroke}` : `${stroke} ${nameOf(o)}`),
    h = a.p[1] * (1.83 / height),
    list = [];
  const you = !played
      ? `${up1(stroke)}. The video doesn’t show where it went.`
      : `${up1(stroke)} ${AIMS[played.aim]}${deep ? `, landing ${m1(deep)} m past the net` : ''}.`,
    needed = fine ? 'Nothing does clearly better from there. Well chosen.' : `${up1(name(best))}.`;
  /* the reasons, each with its weight */
  if (played && !fine) {
    if (best.in - played.in > 0.04) {
      const cause = ['net', 'long', 'wide'].map(k => [k, played[k] - best[k]]).sort((x, y) => y[1] - x[1])[0][0];
      list.push([best.in - played.in, `It goes in ${pc(best.in)} of the time against ${pc(played.in)}: ${CAUSE[cause]}.`]);
    } else if (played.in - best.in > 0.04)
      list.push([0.05, `It is a little riskier, ${pc(best.in)} in against ${pc(played.in)}, but it earns more than it costs.`]);
    if (best.run - played.run > 0.5)
      list.push([(best.run - played.run) * 0.06, `The other player has to run ${m1(best.run)} m for it instead of ${m1(played.run)} m.`]);
    if (deep && best.deep - deep > 1)
      list.push([
        (best.deep - deep) * 0.04,
        `It lands ${m1(best.deep - deep)} m deeper. A ball that drops around the service line can be attacked, a deep one can’t.`,
      ]);
    if (best.aim === 'cross' && played.aim !== 'cross')
      list.push([0.03, 'Across the court the net is up to 15 cm lower, and the diagonal gives you more court to hit into.']);
  } else if (!fine) {
    list.push([0.1, `It goes in ${pc(best.in)} of the time and makes the other player run ${m1(best.run)} m.`]);
  } else {
    const other = a.all.find(o => o.aim !== played.aim) || best,
      more = played.in - other.in > 0.03,
      far = played.run - other.run > 0.4;
    list.push([
      0.1,
      `Yours goes in ${pc(played.in)} of the time${far ? ` and makes the other player run ${m1(played.run)} m` : ''}. The next best, ${name(other)}, ${
        more ? `is riskier: ${pc(other.in)}` : far ? `makes them run only ${m1(other.run)} m` : `gains nothing over it`
      }.`,
    ]);
  }
  if (a.hard.height > 1.12)
    list.push([
      0.06,
      h > 1.2
        ? `You met it at ${m1(a.p[1])} m, ${h > 1.62 ? 'above' : h > 1.42 ? 'at' : 'just under'} your shoulder, where pace is hard to control. ${best.way === 'high' ? 'So it needs height, not speed.' : 'So keep the swing calm.'}`
        : `You met it at only ${m1(a.p[1])} m, so it has to be lifted over the net.`,
    ]);
  if (a.hard.run > 1.12)
    list.push([0.055, `You had ${m1(a.run)} m to run in ${m1(a.time)} s, so a shot that gives you time to recover is worth more.`]);
  const why = list
    .sort((x, y) => y[0] - x[0])
    .slice(0, 3)
    .map(x => x[1]);
  let timing = null;
  if (when) {
    const change = Math.abs(when.p[1] - a.p[1]) > 0.14 ? ` There it is ${m1(when.p[1])} m high instead of ${m1(a.p[1])} m` : '';
    timing =
      when.sooner > 0
        ? `Meet it ${m1(when.sooner)} s sooner, ${m1(Math.max(0.1, when.nearer))} m further into the court.${change ? `${change}, and the other player gets less time.` : ' The other player gets less time.'}`
        : `Let it drop for ${m1(-when.sooner)} s more.${change}${change ? '.' : ''}`;
  }
  /* the two side by side: what a swing has to do, and what it brings */
  const one = o =>
    o && {
      speed: `${Math.round(o.kmh)} km/h`,
      lift: `${Math.abs(deg(o.up))}°${deg(o.up) < 0 ? ' down' : ''}`,
      side: sideways(o.side),
      deep: `${m1(o === played ? (deep ?? o.deep) : o.deep)} m`,
      in: pc(o.in),
      run: `${m1(o.run)} m`,
      win: pc(o.win),
    };
  return { fine, you, needed, why, timing, table: { played: one(played), best: one(best) } };
}
