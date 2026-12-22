/* ===== filling in tennis whose recordings are gone =====
   For each day in a range you name without a recorded session, this makes an estimate from the sessions that were recorded. It borrows
   one played at the same time of year, keeps its length inside the limits you give, and scales shots, distance and energy to match.
   The result is a plausible day, not a memory of that day. So estimates stay in a list of their own, are drawn lighter, and never
   count toward averages, records, training load or recovery. The same data always gives the same estimates. */
const REST_DAY = 30; // exercise minutes: under this, a watch that was on saw no tennis
function dice(seed) {
  let a = (seed * 2654435761) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const yearDay = day => day - Date.UTC(ut(day).getUTCFullYear(), 0, 1) / DAYMS;
/* recorded sessions, weighted toward the same time of year, the nearest years and the same half of the week */
function lookalikes(day, pool) {
  const weekend = dowM(day) > 4;
  return pool.map(s => {
    const gap = Math.abs(yearDay(day) - yearDay(s.day)),
      season = Math.min(gap, 365 - gap) / 25,
      years = Math.abs(day - s.day) / 365;
    return Math.exp((-season * season) / 2 - years / 3) * (weekend === dowM(s.day) > 4 ? 1.5 : 1) + 1e-6;
  });
}
function draw(pool, weight, roll) {
  let left = roll * sum(weight);
  for (let k = 0; k < pool.length; k++) if ((left -= weight[k]) <= 0) return pool[k];
  return pool.at(-1);
}
function estimateDay(day, pool, lo, hi) {
  const roll = dice(day),
    weight = lookalikes(day, pool),
    near = by => 1 + (roll() + roll() - 1) * by,
    first = draw(pool, weight, roll()),
    min = Math.round(clamp(first.min * near(0.05), lo, hi));
  /* a figure is scaled from a session that has one; if that lands past the best ever recorded, another session is drawn instead */
  const scaled = (key, spread, digits = 1) => {
    const have = pool.map((p, k) => [p, weight[k]]).filter(x => x[0][key]);
    if (!have.length) return null;
    const best = Math.max(...have.map(x => x[0][key]));
    let from = first[key] ? first : null,
      v = Infinity;
    for (let tries = 0; tries < 8 && v > best; tries++) {
      const s =
        from ||
        draw(
          have.map(x => x[0]),
          have.map(x => x[1]),
          roll(),
        );
      from = null;
      v = (s[key] / s.min) * min * near(spread);
    }
    return Math.round(Math.min(v, best) * digits) / digits;
  };
  return {
    ...{ id: 'e' + day, ty: 'Tennis', g: 'tennis', nm: 'Tennis', est: 1, d: isoOf(day), min, s: min * 60 },
    at: Math.round(first.at + (roll() - 0.5) * 12),
    shots: scaled('shots', 0.05),
    km: scaled('km', 0.04, 100),
    kcal: scaled('kcal', 0.04),
    hr: first.hr ? Math.round(first.hr + (roll() - 0.5) * 4) : null,
  };
}
/* fill: {from, to, lo, hi, skip}. exercise(day): the watch's exercise minutes that day, or null when it logged none. */
function fillGaps(court, fill, exercise = () => null) {
  if (!fill?.from || !fill.to) return [];
  const all = court.filter(s => s.min >= 45 && !s.left).map(s => ({ ...s, day: dn(s.d) })),
    inside = all.filter(s => s.min >= fill.lo && s.min <= fill.hi),
    pool = inside.length >= 20 ? inside : all,
    played = new Set(court.map(s => dn(s.d))),
    out = [];
  if (pool.length < 10) return out; // too little to borrow from
  for (let day = dn(fill.from); day <= dn(fill.to); day++) {
    if (played.has(day)) continue;
    const ex = exercise(day),
      doubt = ex != null && ex < REST_DAY ? 1 : 0;
    if (!(doubt && fill.skip)) out.push({ ...estimateDay(day, pool, fill.lo, fill.hi), doubt });
  }
  return out;
}
/* How close do estimates come? Each recorded session is estimated as if it were missing, without itself in the pool. */
function testFill(court, fill) {
  const pool = court.filter(s => s.min >= fill.lo && s.min <= fill.hi && !s.left).map(s => ({ ...s, day: dn(s.d) })),
    off = { min: [], shots: [], hr: [] };
  for (const s of pool) {
    const e = estimateDay(
      s.day,
      pool.filter(p => p !== s),
      fill.lo,
      fill.hi,
    );
    for (const k in off) if (s[k] && e[k]) off[k].push(Math.abs(e[k] - s[k]));
  }
  return { n: pool.length, min: avg(off.min), shots: avg(off.shots), hr: avg(off.hr) };
}
