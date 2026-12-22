// Turns a session's totals into its shots, and each rally into strokes and ball flights. No drawing here, only numbers.
//
// A player's own measure: x to his right, y up, z from the net back to him (his baseline is at 11.885). The other player's is turned round.
import { at, COURT, shoot } from './flight.js';
import { choose, contact } from './takes.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
/* the same session always gives the same shots */
export function seeded(text) {
  let h = 1779033703 ^ String(text).length;
  for (const c of String(text)) ((h = Math.imul(h ^ c.charCodeAt(0), 3432918353)), (h = (h << 13) | (h >>> 19)));
  let a = h >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.between = (lo, hi) => lo + (hi - lo) * next();
  next.around = (mid, wide) => {
    const u = Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(2 * Math.PI * next());
    return mid + wide * clamp(u, -2.2, 2.2);
  };
  next.mixed = list => {
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(next() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    return list;
  };
  return next;
}

export const NAMES = {
  forehand: 'Forehand',
  backhand: 'Backhand',
  slice: 'Slice',
  serve: 'Serve',
  volley: 'Forehand volley',
  backvolley: 'Backhand volley',
  overhead: 'Overhead',
};
/* how a club player's shots divide up, and how fast each kind goes (km/h). Forehand and backhand are the averages of his filmed shots, the
   others what goes with them. Both can be changed in the window */
export const USUAL = {
  mix: { forehand: 47, backhand: 31, slice: 7, serve: 10, volley: 3, backvolley: 1.5, overhead: 0.5 },
  kmh: { forehand: 79, backhand: 79, slice: 62, serve: 125, volley: 56, backvolley: 53, overhead: 100 },
};
const SPREAD = { forehand: 8, backhand: 7, slice: 5, serve: 8, volley: 6, backvolley: 6, overhead: 9 },
  SPIN = {
    forehand: [1500, 260],
    backhand: [1400, 240],
    slice: [-1500, 250],
    serve: [1300, 250],
    volley: [-700, 200],
    backvolley: [-800, 200],
    overhead: [500, 200],
  },
  NET = new Set(['volley', 'backvolley', 'overhead']);

/* whole numbers that add up to n and keep the shares */
export function share(n, shares) {
  const all = Object.values(shares).reduce((a, b) => a + Math.max(0, b), 0) || 1,
    exact = Object.entries(shares).map(([k, v]) => [k, (n * Math.max(0, v)) / all]),
    out = Object.fromEntries(exact.map(([k, v]) => [k, Math.floor(v)]));
  let rest = n - Object.values(out).reduce((a, b) => a + b, 0);
  for (const [k] of exact.sort((a, b) => (b[1] % 1) - (a[1] % 1))) if (rest-- > 0) out[k]++;
  return out;
}

/* every shot of a session, in order, and the rallies they belong to. s: {id, shots, min} */
export function shotList(s, { mix = USUAL.mix, kmh = USUAL.kmh, doubles = false } = {}) {
  if (!Object.values(mix).some(x => x > 0)) mix = USUAL.mix;
  const n = Math.round(s.shots),
    seed = `${s.seed ?? s.id}|${n}|${Math.round(s.min || 0)}`,
    rnd = seeded(seed),
    count = share(n, mix),
    serves = count.serve || 0,
    others = Math.max(serves ? Math.round(serves * 0.9) : 0, Math.round(n / 4.2) - serves, serves < n ? 1 : 0),
    rallies = [];
  /* a warm-up from the back of the court, then games in turn: his serve, the other's. They change ends after the first game and after
     every second one from there */
  const warm = Math.min(others, Math.round(others * 0.12) || (serves ? 0 : others));
  for (let i = 0; i < warm; i++) rallies.push({ opens: 'feed', n: 1, long: 1.7, end: 0 });
  let a = serves,
    b = others - warm,
    mine = rnd() < 0.5,
    game = 0;
  while (a + b > 0) {
    const want = 4 + Math.floor(rnd() * 4),
      take = Math.min(want, mine ? a : b);
    for (let i = 0; i < take; i++)
      rallies.push({ opens: mine ? 'me' : 'opp', n: 1, long: 1, side: i % 2 ? 'ad' : 'deuce', game, end: ((game + 1) >> 1) % 2 });
    if (mine) a -= take;
    else b -= take;
    mine = !mine;
    if (take) game++;
  }
  /* the rest of the shots go to rallies of uneven length */
  let left = n - rallies.length;
  while (left < 0 && rallies.length > 1) {
    const i = rallies.findLastIndex(r => r.opens !== 'me');
    rallies.splice(i < 0 ? rallies.length - 1 : i, 1);
    left++;
  }
  const weight = rallies.map(r => r.long * (0.25 - Math.log(1 - rnd() * 0.97)));
  let sum = weight.reduce((x, y) => x + y, 0);
  for (; left > 0; left--) {
    let x = rnd() * sum,
      i = 0;
    while (i < weight.length - 1 && (x -= weight[i]) > 0) i++;
    rallies[i].n++;
    if (rallies[i].n > 16) {
      sum -= weight[i];
      weight[i] = 0;
    }
  }
  /* net shots come at the end of a rally, after an approach */
  const net = [];
  for (const k of NET) for (let i = 0; i < count[k]; i++) net.push(k);
  rnd.mixed(net);
  const slots = rallies.map(r => Array(r.n).fill(null));
  rallies.forEach((r, i) => r.opens === 'me' && (slots[i][0] = 'serve'));
  for (const deep of [3, 2, 1])
    for (const i of rnd.mixed(rallies.map((_, k) => k))) {
      if (!net.length) break;
      const row = slots[i],
        free = row.filter(x => !x).length,
        end = row.lastIndexOf(null);
      if (free >= deep && end >= 0) row[end] = net.pop();
    }
  for (const row of slots) while (net.length && row.includes(null)) row[row.lastIndexOf(null)] = net.pop();
  const ground = [];
  for (const k of ['forehand', 'backhand', 'slice']) for (let i = 0; i < count[k]; i++) ground.push(k);
  rnd.mixed(ground);
  const shots = [],
    busy = rallies.map(r => r.n * 2.8 + (r.opens === 'feed' ? 2 : 4)),
    spare = Math.max(0, (s.min || 0) * 60 - busy.reduce((x, y) => x + y, 0)),
    rest = rallies.map((_, i) => (i && i % 12 === 0 ? 5 : 1) * rnd.between(0.6, 1.4)),
    rests = rest.reduce((x, y) => x + y, 0) || 1;
  let clock = 0;
  rallies.forEach((r, i) => {
    clock += (spare * rest[i]) / rests;
    Object.assign(r, { i, from: shots.length, start: clock });
    delete r.long;
    slots[i].forEach((k, j) => {
      const kind = k || ground.pop() || 'forehand',
        second = kind === 'serve' && rnd() < 0.34,
        mid = (kmh[kind] || USUAL.kmh[kind]) * (second ? 0.78 : 1),
        [spin, wide] = SPIN[kind];
      shots.push({
        n: shots.length + 1,
        rally: i,
        kind,
        second,
        kmh: Math.round(rnd.around(mid, SPREAD[kind] * (mid / USUAL.kmh[kind]))),
        rpm: Math.round(second ? rnd.around(2700, 250) : rnd.around(spin, wide)),
        at: clock + (r.opens === 'me' ? 3 : 4) + j * 2.8,
      });
    });
    clock += busy[i];
  });
  return { seed, shots, rallies, doubles };
}

/* ---- one rally ---- */
export const SIZE = 1.88; // the height the strokes were drawn at
const turned = p => [-p[0], ...(p.length > 2 ? [p[1], -p[2]] : [-p[1]])];
/* where he stands (on the ground under his hips) to meet a ball there, looking a little toward where he sends it */
export function stand(kind, ball, head, height, take) {
  const c = contact(kind, take),
    k = height / SIZE,
    s = Math.sin(head),
    o = Math.cos(head);
  /* heading is a turn to the left */
  const x = c[0] * k,
    f = c[2] * k;
  return { x: ball[0] - (x * o - f * s), z: ball[2] + (x * s + f * o) };
}
/* how fast the ball goes, t seconds after it was hit */
export function speedAt(f, t) {
  const i = clamp(Math.round(t / f.dt), 1, f.path.length - 1),
    a = f.path[i - 1],
    b = f.path[i];
  return Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / f.dt;
}
/* when a flight gets to a distance behind the net on the far side */
function arrives(f, z) {
  for (let i = 1; i < f.path.length; i++) if (-f.path[i][2] >= z) return i * f.dt;
  return null;
}

/* list: from shotList. Returns every hit of the rally in order, with the ball's flight after it.
   A hit: {who, kind, t, at, to, flight, head, stand, ready, shot}. Places are in the hitter's own measure. */
export function play(list, index, { height = SIZE, left = false, other = 1.85 } = {}) {
  const r = list.rallies[index],
    mine = list.shots.slice(r.from, r.from + r.n),
    rnd = seeded(`${list.seed}#${index}`),
    tall = { me: height, opp: other },
    hits = [],
    /* a left-hander's forehand side is the other way round */
    out = who => (who === 'me' && left ? -1 : 1),
    next = who => (who === 'me' ? 'opp' : 'me'),
    side = r.side === 'ad' ? -1 : 1,
    /* in doubles each of them keeps to his half and the ball goes across the court, past the two at the net: to the right for both, or to the
       left for both. Alone he has the whole width */
    half = list.doubles ? (r.opens === 'feed' ? (rnd() < 0.5 ? 1 : -1) : side) : 0,
    WIDE = half ? COURT.double : COURT.single,
    keep = x => (half ? clamp(x, half > 0 ? 0.35 : -5.1, half > 0 ? 5.1 : -0.35) : clamp(x, -4.6, 4.6)),
    ready = { me: { x: half * 2.4, z: 12.9 }, opp: { x: half * 2.4, z: 12.9 } };

  /* he meets the ball at `ball` with `kind` at time t and sends it to `to` */
  const strike = (who, kind, t, ball, to, kmh, rpm, o = {}) => {
    const flight = shoot(ball, to, kmh, rpm, { more: 1.3, ...o }),
      m = out(who),
      head = kind === 'serve' ? 0 : clamp(-Math.atan2(to[0] - ball[0], ball[2] - to[1]) * 0.8, -0.32, 0.32),
      before = hits.at(-1),
      take =
        o.take ??
        choose(
          kind,
          (ball[1] * SIZE) / tall[who],
          kmh,
          before ? speedAt(before.flight, t - before.t) : 0,
          seeded(`${list.seed}#${index}@${hits.length}`),
          who === 'me',
        ),
      st = stand(kind, [ball[0] * m, ball[1], ball[2]], head * m, tall[who], take);
    return { who, kind, t, at: ball, to, flight, head, take, stand: { x: st.x * m, z: st.z }, kmh: flight.kmh, rpm };
  };
  /* the best of several tries at a ball that the other player can meet with `kind` */
  const send = (who, kind, t, ball, wish, o = {}) => {
    const to = next(who),
      m = out(to),
      spot = ready[to];
    let best;
    for (let n = 0; n < 16; n++) {
      const want = wish.meet(n),
        /* the other's measure turned into the hitter's */
        far = [-want.x, -want.z],
        z = wish.land(n),
        k = (ball[2] + z) / (ball[2] + want.z),
        x = wish.before ? ball[0] + ((far[0] - ball[0]) * (ball[2] + z)) / (ball[2] + want.z) : ball[0] + (far[0] - ball[0]) * k,
        land = [clamp(x, -WIDE + 0.12, WIDE - 0.12), -z],
        h = strike(who, kind, t, ball, land, wish.kmh(n), wish.rpm(n), { ...o, ...wish.how });
      let when = null;
      if (wish.high) {
        for (let i = 2; i < h.flight.path.length; i++)
          if (h.flight.path[i][1] <= wish.high && h.flight.path[i - 1][1] > wish.high) {
            when = i * h.flight.dt;
            break;
          }
      } else when = arrives(h.flight, want.z);
      const p = when == null ? [0, -9, 0] : at(h.flight, when),
        meet = turned(p),
        bounce = h.flight.hits[0]?.t ?? 9,
        st = stand(want.kind, [meet[0] * m, meet[1], meet[2]], 0, tall[to]),
        run = Math.hypot(st.x * m - spot.x, st.z - spot.z),
        pace = run / Math.max(0.15, (when ?? 0) - 0.5),
        [lo, hi] = wish.heights,
        bad =
          (when == null ? 90 : 0) +
          (h.flight.netted ? 60 : 0) +
          (wish.before ? (when >= bounce ? 40 : 0) : when <= bounce ? 40 : 0) +
          Math.max(0, lo - meet[1], meet[1] - hi) * 30 +
          Math.max(0, pace - 3.6) * 4 +
          Math.abs(h.flight.kmh - wish.kmh(n)) * 0.6 +
          Math.max(0, Math.abs(meet[0]) - (half ? 5.6 : 4.9)) * 6;
      if (!best || bad < best.bad) best = { bad, h, meet: { t: t + (when ?? 1), ball: meet, kind: want.kind } };
      if (bad < 0.4) break;
    }
    hits.push(best.h);
    return best.meet;
  };

  /* what kind of ball the other side has to send so that `kind` is the natural answer, from where that player waits */
  const wishFor = (who, kind, { short = false, serve = null } = {}) => {
    const m = out(who),
      spot = ready[who],
      right = kind === 'forehand' || kind === 'volley' || kind === 'overhead' ? m : -m;
    if (kind === 'overhead')
      return {
        meet: () => ({ kind, x: spot.x + right * rnd.between(-0.3, 0.8), z: 6 }),
        land: () => rnd.between(8.2, 10.8),
        kmh: () => rnd.between(62, 72),
        rpm: () => rnd.between(-300, 600),
        heights: [2, 3.4],
        high: contact('overhead')[1] * (tall[who] / SIZE),
        before: true,
        how: { lob: true },
      };
    if (kind === 'volley' || kind === 'backvolley')
      return {
        meet: () => ({ kind, x: spot.x + right * rnd.between(0.5, 1.7), z: Math.max(2.6, spot.z - rnd.between(1.1, 1.7)) }),
        land: () => rnd.between(Math.max(7.6, spot.z + 0.6), 11),
        kmh: () => rnd.between(78, 104),
        rpm: () => rnd.between(900, 2300),
        heights: [0.8, 1.65],
        before: true,
      };
    const reach = contact(kind, null, who === 'me')[0] * right * (kind === 'forehand' ? 1 : -1),
      wide = n => right * rnd.between(0, serve ? 1.1 : 2.3 - n * 0.09) + reach;
    if (serve)
      return {
        meet: n => ({ kind, x: spot.x + wide(n), z: rnd.between(12.2, 13.1) }),
        land: () => rnd.between(4.7, 6.15),
        kmh: () => serve.kmh,
        rpm: () => serve.rpm,
        heights: [0.6, 1.3],
      };
    return {
      /* he stands well back and meets many balls high, and his own come down around the service line: so it is in his filmed rallies */
      meet: n => ({
        kind,
        x: keep(spot.x + wide(n)),
        z: short ? rnd.between(8.4, 9.8) : who === 'me' ? rnd.between(12.2, 14.2) : rnd.between(11.4, 13.6),
      }),
      land: () => (short ? rnd.between(4.4, 6.2) : who === 'me' ? rnd.between(6.8, 10.5) : clamp(rnd.around(7, 1.4), 4.6, 10.4)),
      kmh: () => (short ? rnd.between(62, 74) : rnd.between(70, 98)),
      rpm: () => (short ? rnd.between(700, 1500) : rnd.between(900, 1900)),
      heights: who === 'me' ? [0.62, 1.66] : [0.55, 1.25],
    };
  };
  /* the other player's own choice of stroke, and where a player waits next */
  const answer = () => {
    const x = rnd();
    return x < 0.54 ? 'forehand' : x < 0.93 ? 'backhand' : 'slice';
  };
  const recover = (who, hit, coming, when) => {
    /* on his way to the net he gets as far as his legs take him before the next ball is hit */
    if (NET.has(coming))
      ready[who] = {
        x: half ? half * 2.1 : clamp(hit.to[0] * 0.25, -0.9, 0.9),
        z: Math.max(coming === 'overhead' ? 4.6 : 3.9, hit.stand.z - 3.1 * Math.max(0, when - hit.t - 0.36)),
      };
    else
      ready[who] = {
        x: half ? half * rnd.between(2.1, 2.8) : clamp(hit.stand.x * 0.18 + rnd.between(-0.25, 0.25), -1, 1),
        z: rnd.between(12.7, 13.1),
      };
    hit.next = ready[who];
  };

  /* ---- the first ball ---- */
  let t = r.opens === 'feed' ? 1.7 : 4.5,
    i = 0,
    coming;
  const serveFrom = (who, s) => {
      const k = tall[who] / SIZE,
        c = contact('serve'),
        m = out(who);
      return [s * (half ? rnd.between(1.7, 2.5) : rnd.between(0.7, 1.15)) + (c[0] * m - 0.1 * m) * k, c[1] * k, 12.2 - c[2] * k];
    },
    box = (who, s) => {
      /* the one who returns waits behind the box the serve goes to */
      const o = next(who);
      ready[o] = { x: s * rnd.between(3.1, 3.6), z: rnd.between(12.6, 13) };
      ready[who] = { x: s * (half ? 2.2 : 0.8), z: 12.2 };
    };
  /* my shot goes out; the wish decides how the other can answer */
  const mySend = (shot, when, ball, first) => {
    const last = i >= mine.length - 1,
      kind = answer(),
      w = first ? wishFor('opp', kind, { serve: shot }) : wishFor('opp', kind);
    if (!first && NET.has(shot.kind)) {
      w.land = () => rnd.between(6.5, 10.4);
      w.heights = [0.3, 1.6];
      w.meet = () => ({ kind, x: ready.opp.x + rnd.between(-3.2, 3.2), z: rnd.between(11.8, 13.2) });
    }
    w.kmh = () => shot.kmh;
    w.rpm = () => shot.rpm;
    const m = send('me', shot.kind, when, ball, w, last ? { more: 2.6, bounces: 2, wall: 16.1 /* the fence */ } : {});
    hits.at(-1).shot = shot.n;
    return m;
  };
  let start;
  if (r.opens === 'me') {
    box('me', side);
    start = { ...ready };
    coming = mySend(mine[0], t, serveFrom('me', side), true);
    i = 1;
  } else {
    const first = mine[0].kind;
    if (r.opens === 'opp') {
      box('opp', side);
      const second = rnd() < 0.3,
        w = wishFor('me', NET.has(first) ? 'forehand' : first, {
          serve: { kmh: Math.round(rnd.around(second ? 98 : 124, 7)), rpm: second ? 2600 : 1300 },
        });
      if (NET.has(first)) w.meet = () => ({ kind: first, x: ready.me.x, z: 12.4 });
      start = { ...ready };
      coming = send('opp', 'serve', t, serveFrom('opp', side), w);
    } else {
      ready.opp = { x: half * 2.4 + rnd.between(-0.8, 0.8), z: 12.6 };
      if (NET.has(first)) ready.me = { x: half * 2.1, z: first === 'overhead' ? 4.6 : 4 };
      start = { ...ready };
      const c = contact('forehand'),
        k = other / SIZE;
      coming = send('opp', 'forehand', t, [ready.opp.x + c[0] * k, 0.98, ready.opp.z - c[2] * k], wishFor('me', first));
      hits[0].feed = true;
    }
  }
  /* ---- and on until his last shot ---- */
  while (i < mine.length) {
    const shot = mine[i],
      then = mine[i + 1]?.kind;
    if (hits.at(-1).who === 'me') {
      /* the other player's ball, aimed so that my next shot is `shot` */
      const h = hits.at(-1);
      recover('me', h, shot.kind, coming.t);
      const w = wishFor('me', shot.kind, { short: NET.has(then) && !NET.has(shot.kind) });
      if (coming.kind === 'slice' && !NET.has(shot.kind)) {
        w.kmh = () => rnd.between(66, 80);
        w.rpm = () => rnd.between(-2000, -1300);
        w.heights = [0.4, 1.25];
      }
      coming = send('opp', coming.kind, coming.t, coming.ball, w);
      continue;
    }
    recover('opp', hits.at(-1), 'forehand');
    coming = mySend({ ...shot, kind: coming.kind }, coming.t, coming.ball, false);
    i++;
  }
  const last = hits.at(-1),
    end = last.t + Math.min(last.flight.end, (last.flight.hits[0]?.t ?? 1) + 1.5);
  return {
    i: index,
    seed: list.seed,
    hits,
    end,
    opens: r.opens,
    start,
    chase: { ...coming, stand: stand(coming.kind, coming.ball, 0, other) },
    waits: half && partners(hits, half, r.opens, seeded(`${list.seed}#${index}net`), end),
  };
}
/* the two at the net, each in his own measure: where they stand when the ball is hit on the other side. They shift with it and never take it */
function partners(hits, half, opens, rnd, end) {
  const out = {};
  for (const [who, team] of [
    ['mate', 'me'],
    ['two', 'opp'],
  ]) {
    const deep = opens !== 'feed' && opens !== team, // the partner of the one who returns starts at the service line
      nodes = [{ t: 0, x: -half * rnd.between(1.9, 2.4), z: deep ? 6.2 : rnd.between(2.9, 3.4) }];
    hits.forEach((h, i) => {
      if (h.who === team) return;
      nodes.push({
        t: h.t,
        /* toward the middle when the ball is there, back to his own side when it is far out */
        x: -half * clamp(2.1 + (Math.abs(h.at[0]) - 2.6) * 0.16 + rnd.between(-0.12, 0.12), 1.6, 2.7),
        z: deep && i < 2 ? 6 : clamp(3.1 + rnd.between(-0.25, 0.3), 2.7, 3.5),
      });
    });
    out[who] = nodes.map(n => ({ ...n, t: Math.min(n.t, end) }));
  }
  return out;
}
