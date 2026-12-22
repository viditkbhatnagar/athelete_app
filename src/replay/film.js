// Rallies read from a video of him playing: when and where he met each ball, how it came and how it left. Nothing here is made up from
// totals; where a ball was out of the picture, the flight is the one that joins what was seen before and after.
import { fly } from './flight.js';
import raw from './film.json' with { type: 'json' };
import { seeded, SIZE, stand } from './rally.js';
import { TAKES } from './takes.js';

const KIND = { f: 'forehand', b: 'backhand', d: 'forehand' },
  LEAD = 1.7, // how long a rally runs before its first hit
  clamp = (v, a, b) => Math.min(b, Math.max(a, v)),
  speed = v => Math.round(Math.hypot(v[0], v[1], v[2]) * 3.6);

/* the same shape as `shotList` in rally.js gives, so that the rest needs to know nothing about it */
export function filmList() {
  const shots = [],
    rallies = raw.rallies.map((r, i) => {
      const from = shots.length;
      for (const h of r.hits)
        if (h.k !== 'o')
          shots.push({
            n: shots.length + 1,
            rally: i,
            kind: KIND[h.k],
            feed: h.k === 'd',
            kmh: speed(h.v[0]),
            rpm: h.v[0][3],
            at: r.at + h.t,
            seen: !h.guess,
          });
      return { i, from, n: shots.length - from, opens: 'feed', end: 0, start: r.at };
    });
  return { seed: 'film', film: true, shots, rallies };
}

/* one flight out of the pieces it was measured in */
function flight(at, legs) {
  const out = { path: [at.slice()], hits: [], dt: 1 / 240, netted: false };
  let p = at,
    gone = 0;
  legs.forEach(([x, y, z, rpm, T], i) => {
    const f = fly(p, [x, y, z], rpm, T == null ? { bounces: 2, more: 2.2, wall: 16.1 } : { bounces: 9, more: 0 }),
      n = T == null ? f.path.length - 1 : Math.min(f.path.length - 1, Math.round(T / f.dt));
    for (let k = 1; k <= n; k++) out.path.push(f.path[k]);
    /* the second piece begins where the ball comes off the ground */
    if (legs.length > 1 && !i) out.hits.push({ t: n * f.dt, at: [f.path[n][0], 0.0335, f.path[n][2]], v: legs[1].slice(0, 3) });
    else for (const h of f.hits) if (h.t <= n * f.dt + 1e-6) out.hits.push({ ...h, t: h.t + gone });
    out.netted ||= f.netted;
    p = [f.path[n][0], Math.max(0.0336, f.path[n][1]), f.path[n][2]];
    gone += n * f.dt;
  });
  out.end = (out.path.length - 1) * out.dt;
  return out;
}

/* what `play` in rally.js gives for a rally that never happened, for one that did */
export function relive(list, index, { height = SIZE, other = 1.85 } = {}) {
  const r = raw.rallies[index],
    rnd = seeded(`film#${index}`),
    tall = { me: height, opp: other },
    hits = [];
  let n = list.rallies[index].from;
  for (const h of r.hits) {
    const mine = h.k !== 'o',
      who = mine ? 'me' : 'opp',
      t = LEAD + h.t,
      f = flight(h.at, h.v),
      v = h.v[0],
      /* the other player's stroke is not in the picture: the one that needs less running */
      kind = mine ? KIND[h.k] : h.at[0] > (hits.at(-2)?.stand.x ?? 0) - 0.15 ? 'forehand' : 'backhand',
      high = (h.at[1] * SIZE) / tall[who],
      all = mine ? TAKES[`own_${kind}`] : TAKES[kind],
      take = all.reduce((a, b) => {
        const off = x =>
          Math.abs(x.hit[1] - high) +
          (h.k === 'd' && !/feed/.test(x.n) ? 1 : h.k !== 'd' && /feed/.test(x.n) ? 0.25 : 0) +
          (mine ? 0 : rnd() * 0.3);
        return off(b) < off(a) ? b : a;
      }),
      head = clamp(-Math.atan2(v[0], -v[2]) * 0.6, -0.3, 0.3);
    hits.push({
      who,
      kind,
      t,
      at: h.at,
      to: f.hits[0] ? [f.hits[0].at[0], f.hits[0].at[2]] : [0, -9],
      flight: f,
      head,
      take,
      stand: stand(kind, h.at, head, tall[who], take),
      kmh: speed(v),
      rpm: v[3],
      shot: mine ? ++n : undefined,
      feed: h.k === 'd',
      seen: !h.guess,
      open: h.last, // nobody saw where the last ball of a rally came down
      wait: h.wait,
    });
  }
  /* where each of them waits between two shots: he is in the picture then, the other player is not */
  hits.forEach((h, i) => {
    const at = hits[i + 1]?.wait;
    h.next = h.who === 'me' ? { x: at ? at[0] : h.stand.x * 0.4, z: at ? at[1] : 12.6 } : { x: clamp(h.stand.x * 0.25, -1, 1), z: 12.7 };
  });
  const last = hits.at(-1),
    first = hits[0],
    him = hits.find(h => h.who === 'me'),
    land = last.flight.hits[0]?.t ?? 1,
    when = Math.min(last.flight.end, land + 0.45),
    p = last.flight.path[Math.round(when * 240)] ?? last.flight.path.at(-1),
    ball = [-p[0], Math.max(0.3, p[1]), Math.min(15, -p[2])];
  return {
    i: index,
    seed: list.seed,
    hits,
    end: last.t + Math.min(last.flight.end, land + 1.4),
    opens: 'feed',
    start: {
      me: first.who === 'me' ? { ...first.stand } : { x: first.wait?.[0] ?? him.stand.x * 0.5, z: first.wait?.[1] ?? 12.6 },
      opp: first.who === 'opp' ? { ...first.stand } : { x: 0, z: 12.7 },
    },
    chase: { t: last.t + when, ball, kind: 'forehand', stand: stand('forehand', ball, 0, other) },
    film: true,
  };
}
