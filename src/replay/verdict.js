// What the shot coach says about every filmed shot, summed up for the Tennis screen. Worked out while the page is built, so that the card
// and the coach in the replay can never disagree.
import { advise } from './coach.js';
import { filmList, relive } from './film.js';
import { Track } from './track.js';
import SURE from './sure.json' with { type: 'json' };

const mean = l => l.reduce((a, b) => a + b, 0) / (l.length || 1),
  r2 = v => Math.round(v * 100) / 100,
  HEIGHT = 1.83;

export function advices() {
  const film = filmList();
  return film.rallies.flatMap((_, i) => {
    const r = relive(film, i, { height: HEIGHT }),
      who = { me: new Track(r, 'me', { height: HEIGHT }), opp: new Track(r, 'opp', { height: 1.85 }) };
    return r.hits.map((h, k) => ({ n: h.shot, a: advise(r, k, (w, t) => who[w].root(t), { height: HEIGHT }) })).filter(x => x.a);
  });
}
export function verdict() {
  const all = advices(),
    judged = all.filter(x => x.a.played?.land),
    band = (name, lo, hi) => {
      const l = judged.filter(x => x.a.p[1] >= lo && x.a.p[1] < hi).map(x => x.a);
      return {
        name,
        n: l.length,
        in: [r2(mean(l.map(a => a.played.in))), r2(mean(l.map(a => a.best.in)))],
        deep: [r2(mean(l.map(a => a.played.deep))), r2(mean(l.map(a => a.best.deep)))],
      };
    },
    early = all.filter(x => x.a.when?.sooner > 0).map(x => x.a);
  return {
    shots: filmList().shots.length,
    judged: judged.length,
    fine: judged.filter(x => x.a.gain < 0.03).length,
    deep: [r2(mean(judged.map(x => -x.a.played.land[1]))), r2(mean(judged.map(x => x.a.best.deep)))],
    in: [r2(mean(judged.map(x => x.a.played.in))), r2(mean(judged.map(x => x.a.best.in)))],
    bands: [
      band('Below the knee', 0, 0.55),
      band('Knee to hip', 0.55, 1.05),
      band('Hip to shoulder', 1.05, 1.45),
      band('Above the shoulder', 1.45, 9),
    ],
    early: { n: early.length, of: all.length, from: r2(mean(early.map(a => a.p[1]))), to: r2(mean(early.map(a => a.when.p[1]))) },
    /* for each shot: in how many of 100 versions of the coach, each with other assumptions, the target stays the same, and between which depths most of them aim */
    sure: SURE,
    most: judged
      .slice()
      .sort((a, b) => b.a.gain - a.a.gain)
      .slice(0, 6)
      .map(x => x.n),
    /* the few places the better choices go to: metres to the right of the middle, metres past the net, how far they scatter, how many */
    aims: Object.values(
      judged.reduce((all, { a }) => {
        const s = a.best.spread,
          k = `${Math.round(s.x)}|${Math.round(s.z / 3)}`;
        (all[k] ||= []).push([s.x, -s.z, s.sx, s.sz]);
        return all;
      }, {}),
    ).map(l => [...[0, 1, 2, 3].map(i => r2(mean(l.map(x => x[i])))), l.length]),
    /* where each one came down and where the better one would */
    spots: judged.map(({ n, a }) => [
      n,
      r2(a.played.land[0]),
      r2(-a.played.land[1]),
      r2(a.best.spread.x),
      r2(-a.best.spread.z),
      a.gain < 0.03 ? 1 : 0,
    ]),
  };
}
if (process.argv[1]?.endsWith('verdict.js')) {
  const v = verdict();
  console.log(JSON.stringify({ ...v, spots: v.spots.length }, null, 1));
}
