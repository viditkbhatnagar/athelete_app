/* ===== shot counts from SwingVision =====
   Its free plan has no export, but a player's web profile lists every session with the shots hit. Copying that page and pasting it
   here is enough: each line is matched to the tennis session the watch logged at the same time. */
const SWING_ROW =
  /(?:([A-Z][a-z]{2}) (\d{1,2}), (\d{4}) at (\d{1,2}):(\d{2}) ([AP])M|(an?|\d+) (minute|hour)s? ago)\s*\|?\s*(\d{1,2}):(\d{2})(?!\d)/g;
function readSwing(text, now = new Date()) {
  const heads = [...String(text).matchAll(SWING_ROW)],
    figure = (part, re) => {
      const m = part.match(re);
      return m ? parseFloat(m[1].replace(/,/g, '')) : null;
    };
  return heads
    .map((m, i) => {
      const part = text.slice(m.index + m[0].length, heads[i + 1]?.index),
        shots = figure(part, /([\d,]+)\s*shots hit/),
        km = figure(part, /([\d.]+)\s*km\b/),
        mi = figure(part, /([\d.]+)\s*mi\b/),
        o = { t: '', min: +m[9] * 60 + +m[10], shots, km: km ?? (mi && Math.round(mi * 160.9344) / 100) };
      o.kcal = figure(part, /([\d,]+)\s*cal/);
      o.hr = figure(part, /(\d+)\s*bpm/);
      if (m[1]) o.t = `${m[3]}-${pad(MON.indexOf(m[1]) + 1)}-${pad(m[2])}T${pad((+m[4] % 12) + (m[6] === 'P' ? 12 : 0))}:${m[5]}`;
      else {
        // the newest sessions only say "2 hours ago"
        const ago = (parseInt(m[7]) || 1) * (m[8] === 'hour' ? 60 : 1),
          d = new Date(now - ago * 6e4);
        o.t = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
        o.about = 1;
      }
      return o;
    })
    .filter(o => o.shots || (o.min >= 10 && (o.km || o.hr)));
}
const startOf = t => dn(t.slice(0, 10)) * 1440 + +t.slice(11, 13) * 60 + +t.slice(14, 16);
/* a new paste updates sessions already here and adds the rest, so pasting only the latest page is fine */
function mergeSwing(old, fresh) {
  const near = (a, b) => Math.abs(startOf(a.t) - startOf(b.t)) <= (a.about || b.about ? 90 : 5),
    out = [];
  for (const r of [...fresh.filter(r => !r.about), ...old.filter(r => !r.about), ...fresh, ...old])
    if (!out.some(x => near(x, r))) out.push(r);
  return out.sort((a, b) => (a.t < b.t ? -1 : 1));
}
/* A line with no match is tennis Apple Health has no record of, so it joins as a session of its own. */
function joinSwing(sessions, rows) {
  const court = sessions.filter(s => s.ty === 'Tennis').map(s => ({ s, at: dn(s.d) * 1440 + s.at })),
    shots = new Map(),
    only = [];
  for (const r of rows) {
    const at = startOf(r.t),
      best = court
        .filter(c => !shots.has(c.s.id) && Math.abs(c.at - at) <= (r.about ? 75 : 20))
        .sort((a, b) => Math.abs(a.at - at) - Math.abs(b.at - at))[0];
    if (best) shots.set(best.s.id, r.shots);
    else if (r.min >= 10)
      only.push({
        id: 'sv' + at,
        ty: 'Tennis',
        d: r.t.slice(0, 10),
        at: at % 1440,
        s: r.min * 60,
        km: r.km,
        kcal: r.kcal,
        hr: r.hr,
        shots: r.shots,
        sv: 1,
      });
  }
  return { shots, only };
}
const perHour = s => (s.shots && s.min >= 20 ? Math.round((s.shots / s.min) * 60) : null);
