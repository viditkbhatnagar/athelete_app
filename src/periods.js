/* ===== Health, Workouts and Year over a longer stretch =====
   Left on Latest, Health and Workouts show the last days in detail. With a period chosen they show every reading and session in it. */
const SIGNALS = [
  { k: 'asleep', t: 'Sleep a night', f: hm, axis: v => v / 60 + ' h', steps: [30, 60, 120], m: 'sleep', w: 2, min: 60 },
  { k: 'hrv', t: 'Heart rate variability', u: 'ms', m: 'hrv', w: 2, min: 14 },
  { k: 'rhr', t: 'Resting heart rate', u: 'bpm', m: 'heart', w: 2, min: 8 },
  { k: 'steps', t: 'Steps a day', m: 'run', w: 2, min: 2000 },
  { k: 'ex', t: 'Exercise minutes a day', u: 'min', m: 'run', min: 20 },
  { k: 'move', t: 'Active energy a day', u: 'kcal', m: 'heart', min: 200 },
  { k: 'dist', t: 'Distance on foot a day', key: 'one', conv: v => v * U().k, u: () => U().n, m: 'run', min: 2 },
  { k: 'bed', t: 'Asleep by', f: clock, key: 'clock', steps: [30, 60, 120], m: 'sleep', min: 60, later: 1 },
  { k: 'wake', t: 'Awake at', f: clock, key: 'clock', steps: [30, 60, 120], m: 'sleep', min: 60, later: 1 },
  { k: 'deep', t: 'Deep sleep a night', u: 'min', m: 'sleep', min: 20 },
  { k: 'rem', t: 'REM sleep a night', u: 'min', m: 'sleep', min: 30 },
  { k: 'vo2', t: 'Cardio fitness (VO₂ max)', key: 'one', m: 'run', min: 3 },
  { k: 'whr', t: 'Walking heart rate', u: 'bpm', m: 'heart', min: 8 },
  { k: 'hrr', t: 'Heart rate recovery, 1 min', u: 'bpm', m: 'heart', min: 8 },
  { k: 'resp', t: 'Breaths a minute, asleep', key: 'one', m: 'sleep', min: 2 },
  { k: 'spo2', t: 'Blood oxygen', u: '%', key: 'one', m: 'swim', min: 3 },
  { k: 'temp', t: 'Wrist temperature, asleep', u: '°C', key: 'one', m: 'heart', min: 1 },
  { k: 'weight', t: 'Weight', key: 'one', conv: v => (eff().kg === 'lb' ? v * 2.20462 : v), u: () => eff().kg, min: 3 },
  { k: 'stand', t: 'Stand hours a day', m: 'run', min: 4 },
  { k: 'flights', t: 'Flights climbed a day', m: 'run', min: 6 },
  { k: 'light', t: 'Daylight a day', u: 'min', min: 30 },
];
/* one measurement over the days chosen: single days as dots, or whole weeks when there are too many, and a moving average */
function trend(D, span, o) {
  const n = span.b - span.a + 1,
    at = i => {
      const v = D.at(o.k, i);
      return v == null ? null : o.conv ? o.conv(v) : v;
    },
    v = seq(n, i => at(span.a + i)),
    has = v.filter(x => x != null);
  if (has.length < 5) return null;
  const dense = has.length > n / 5,
    w = n <= 130 ? 7 : n <= 400 ? 14 : 28,
    mean = (a, b) => avg(seq(b - a + 1, k => v[a + k]).filter(x => x != null)),
    key = o.key || (o.f === hm ? 'hm' : 'int'),
    unit = typeof o.u === 'function' ? o.u() : o.u || '',
    show = o.f || (x => FM[key](x) + (unit ? (unit === '%' ? '%' : ' ' + unit) : '')),
    line = dense
      ? v.map((x, i) => (seq(w, k => v[i - k]).filter(y => y != null).length >= w / 3 ? mean(Math.max(0, i - w + 1), i) : null))
      : v,
    dots = !dense ? null : n <= 400 ? v : v.map((x, i) => (i % 7 === 3 ? mean(Math.max(0, i - 3), Math.min(n - 1, i + 3)) : null)),
    now = avg(has),
    before = spanBefore(D, span),
    was = before ? seq(before.b - before.a + 1, i => at(before.a + i)).filter(x => x != null) : has.length > 400 ? has.slice(0, 90) : [],
    d = was.length > 20 ? (before ? now : avg(has.slice(-90))) - avg(was) : null,
    by = d == null ? '' : (o.f ? hm : FM[key])(Math.abs(d)) + (o.f || !unit ? '' : unit === '%' ? '%' : ' ' + unit),
    level = !/[1-9]/.test(by),
    way = o.later ? ['later', 'earlier'] : ['more', 'less'],
    since = before ? before.name : 'at the start',
    B = buckets(D, span.a, span.b);
  return card({
    span: o.w || 1,
    title: o.t,
    m: o.m,
    big: num(now, key, unit),
    sub: `average over ${plural(has.length, 'day')}${d == null ? '' : level ? `, the same as ${since}` : `, ${by} ${d > 0 ? way[0] : way[1]} than ${since}`}`,
    tag: d == null || level ? '' : (d > 0 ? '+' : '−') + by,
    src: D.d.sources?.[0]?.kind === 'watch' && !/^(steps|dist|flights|weight)$/.test(o.k) ? WATCH : 'Apple Health',
    body: lines({
      h: o.w ? 170 : 130,
      label: `${o.t} ${span.said}`,
      min: o.min,
      gap: dense ? Math.max(12, w) : 200,
      s: [
        ...(dots ? [{ n: n <= 400 ? 'day' : 'week', v: dots, dots: 1, r: n > 130 ? 1.6 : 0 }] : []),
        { n: dense ? `${w}-day average` : '', v: line },
      ],
      x: i => dFull(D.s0 + span.a + i),
      xt: W => dateTicks(D.s0 + span.a, n, W),
      yf: o.axis || o.f || FM[key],
      steps: o.steps,
      fmt: show,
    }),
    table: () => [
      [B[0].m == null ? 'Week' : 'Month', 'Average', 'Lowest', 'Highest'],
      B.slice()
        .reverse()
        .map(x => {
          const l = seq(x.b - x.a + 1, k => (x.a + k >= span.a && x.a + k <= span.b ? at(x.a + k) : null)).filter(y => y != null);
          return [x.name, ...(l.length ? [show(avg(l)), show(Math.min(...l)), show(Math.max(...l))] : ['–', '–', '–'])];
        }),
    ],
  });
}
/* the days with any reading at all, so filters offer no empty years */
function measured(D) {
  const first = Math.min(...SIGNALS.map(o => D.d.col[o.k]?.findIndex(v => v != null) ?? -1).filter(i => i >= 0), D.L),
    y = i => ut(D.s0 + i).getUTCFullYear();
  return { first, years: seq(y(D.L) - y(first) + 1, k => y(D.L) - k) };
}
function healthOver(D, span, filters) {
  const m = k => D.mean(k, span.a, span.b),
    [sl, hv, rr] = ['asleep', 'hrv', 'rhr'].map(m),
    cs = SIGNALS.map(o => trend(D, span, o)).filter(Boolean);
  return {
    say: [
      sl ? `You slept ${hm(sl.m)} a night ${span.said}.` : `Your health ${span.said}.`,
      hv ? `HRV averaged ${int(hv.m)} ms.` : rr ? `Resting heart rate averaged ${int(rr.m)}.` : '',
    ],
    facts: [`${plural(cs.length, 'measurement')}`, sl && `${plural(sl.n, 'night')} of sleep`, rr && `Resting heart rate ${int(rr.m)} bpm`],
    ...{ cs, filters },
    none: `Nothing was measured ${span.said}. Choose another period.`,
  };
}

function workoutsOver(D, v, filters) {
  const from = D.ses[0]?.i || 0,
    span = spanOf(D, v.span, from),
    any = matching(D, D.ses, v),
    T = within(any, span),
    cs = [],
    sport = v.sport && GROUP[v.sport].toLowerCase();
  if (!T.length)
    return {
      ...{ say: [`No ${sport || 'workouts'} ${span.said}`, v.long ? 'of that length.' : 'yet.'], facts: [], cs, filters },
      none: 'Nothing matches. Choose a longer period, or clear the filters.',
    };
  const src = logged(T);
  cs.push(timeCard(D, T, span, { all: any, from, title: 'Time training', m: v.sport || 'run', src, name: 'training' }));
  if (!v.sport && !v.long) {
    const n = span.b - span.a + 1,
      cut = k => D[k].slice(span.a, span.b + 1);
    cs.push(
      card({
        span: 2,
        title: 'Load and fitness',
        m: 'run',
        big: num(Math.max(...cut('fit')), 'int'),
        sub: `highest fitness ${span.said}, a 42-day average of load`,
        src: HERE + ': minutes × heart rate zone',
        body: [
          lines({
            h: 150,
            label: `Fitness and fatigue ${span.said}`,
            zero: 1,
            s: [
              { n: 'Fatigue, 7-day load', v: cut('fat'), cls: 'm' },
              { n: 'Fitness, 42-day load', v: cut('fit') },
            ],
            x: i => dFull(D.s0 + span.a + i),
            xt: W => dateTicks(D.s0 + span.a, n, W),
          }),
          '<div class="key"><span><i></i>Fitness, 42 days</span><span><i style="background:var(--ink3)"></i>Fatigue, 7 days</span></div>',
        ],
      }),
    );
  }
  const km = sum(T.filter(travels).map(s => s.km)),
    beat = T.filter(s => s.hr),
    long = T.reduce((a, b) => (b.min > a.min ? b : a));
  const totals = card({
    title: 'In all',
    m: v.sport || 'run',
    body: tiles([
      ['Sessions', int(T.length)],
      ['Days trained', int(new Set(T.map(s => s.i)).size)],
      ['Distance', km > 1 ? dist(km) : null],
      ['Energy', int(roughly(T, sum(T.map(s => s.kcal || 0)), 1000)) + ' kcal'],
      ['Average heart rate', beat.length ? int(avg(beat.map(s => s.hr))) : null],
      ['Longest', hm(long.min)],
    ]),
    src,
  });
  const by = {};
  T.forEach(s => (by[s.g] = by[s.g] || []).push(s));
  const sp = Object.entries(by).sort((a, b) => time(b[1]) - time(a[1])),
    split =
      sp.length > 1 &&
      card({
        title: 'Split between sports',
        body: `<div style="--k:78px;display:grid;gap:6px">${sp.map(([g, l]) => `<div class="m-${g}">${row(GROUP[g], time(l) / time(sp[0][1]), hShort(time(l)), `${GROUP[g]}|${hm(time(l))}::|${l.length}::sessions|${int((time(l) / time(T)) * 100)}%::of your time`)}</div>`).join('')}</div>`,
        src,
        table: () => [['Sport', 'Time', 'Sessions'], sp.map(([g, l]) => [GROUP[g], hm(time(l)), l.length])],
      });
  const z = [0, 0, 0, 0, 0];
  for (const s of T) if (s.z) s.z.forEach((x, k) => (z[k] += x / 60));
  const zones =
    D.lim &&
    sum(z) > 20 &&
    card({
      title: 'Time in heart rate zones',
      m: 'heart',
      big: num(((z[0] + z[1]) / sum(z)) * 100, 'int', '% easy'),
      sub: 'share of time in zones 1 and 2',
      body: zoneRows(D, z, hShort),
      src: `Heart rate reserve, max ${D.hrMax}`,
      table: () => [['Zone', 'Beats a minute', 'Time'], z.map((x, i) => [i + 1, zoneName(D, i), hm(x)])],
    });
  const fields = ['day', 'name', 'at', 'min', ...(T.some(s => s.shots) ? ['shots'] : []), 'km', 'hr', 'kcal', 'load'];
  cs.push(totals, split, zones, everySession(D, T, fields, src));
  const hours = totalHours(T);
  return {
    say: [
      `${T.some(s => s.est) ? 'About ' : ''}${hours < 10 ? hm(time(T)) : int(hours) + ' hours'} of ${sport || 'training'} ${span.said}.`,
      `${plural(T.length, 'session')}.`,
    ],
    facts: [`${hm(time(T) / T.length)} a session`, km > 1 && dist(km), !sport && sp[0] && `Mostly ${GROUP[sp[0][0]].toLowerCase()}`],
    ...{ cs, filters },
  };
}

/* every day of every year, one strip under the other */
function everyYear(D, years, side) {
  const cs = [],
    first = D.ses[0]?.i || 0,
    of = y => D.ses.filter(s => +s.d.slice(0, 4) === y),
    top = Math.max(60, ...D.mins),
    box = h('div', 'strips');
  for (const y of years.slice().reverse()) {
    const l = of(y),
      a = dn(y + '-01-01'),
      z = dn(y + '-12-31'),
      val = d => D.mins[d - D.s0] || 0,
      e = h('div', '', `<p><b>${y}</b> ${int(totalHours(l))} hours, ${plural(new Set(l.map(s => s.i)).size, 'day')}</p>`);
    e.append(
      heat(
        a,
        z,
        d => (d < D.s0 + first || d > D.s0 + D.L ? 0 : val(d)),
        d =>
          d > D.s0 + D.L
            ? [['', '', 'Still to come']]
            : d < D.s0 + first
              ? [['', '', 'No data']]
              : (D.on[d - D.s0] || []).length
                ? D.on[d - D.s0].map(s => ['', s.nm, hm(s.min)])
                : [['', '', 'No workout']],
        `Training minutes for every day of ${y}`,
        top,
      ),
    );
    box.append(e);
  }
  const src = logged(D.ses);
  cs.push(
    card({
      span: 4,
      title: `Every day since ${years[0]}`,
      m: 'run',
      tag: `${int(D.mins.filter(Boolean).length)} training days`,
      body: box,
      src,
    }),
  );
  const hours = years.map(y => time(of(y))),
    mon = {};
  for (const s of D.ses) mon[s.d.slice(0, 7)] = (mon[s.d.slice(0, 7)] || 0) + s.min;
  const best = Object.entries(mon).sort((a, b) => b[1] - a[1])[0],
    long = D.ses.reduce((a, b) => (b.min > a.min ? b : a)),
    by = {};
  D.ses.forEach(s => (by[s.g] = by[s.g] || []).push(s));
  const sp = Object.entries(by).sort((a, b) => time(b[1]) - time(a[1]));
  let run = 0,
    streak = { n: 0 };
  D.mins.forEach((m, i) => {
    run = m ? run + 1 : 0;
    if (run > streak.n) streak = { n: run, i };
  });
  cs.push(
    card({
      span: 2,
      title: 'Hours by year',
      m: 'run',
      big: num(totalHours(D.ses), 'int', 'hours'),
      sub: `${int(avg(hours) / 60)} a year on average`,
      body: bars({
        h: 170,
        label: 'Training hours by year',
        v: hours,
        hi: hours.indexOf(Math.max(...hours)),
        steps: [600, 1200, 3000, 6000, 12000],
        yf: v => v / 60 + ' h',
        fmt: hm,
        name: 'training',
        x: i => String(years[i]),
        xt: () => years.map((y, i) => [i, String(y)]),
      }),
      src,
      table: () => [['Year', 'Time', 'Sessions'], years.map((y, i) => [y, hm(hours[i]), of(y).length])],
    }),
  );
  if (sp.length > 1)
    cs.push(
      card({
        title: 'Hours by sport',
        body: `<div style="--k:78px;display:grid;gap:8px">${sp.map(([g, l]) => `<div class="m-${g}">${row(GROUP[g], time(l) / time(sp[0][1]), hShort(time(l)), `${GROUP[g]}|${hm(time(l))}::|${l.length}::sessions`)}</div>`).join('')}</div>`,
        src,
        table: () => [['Sport', 'Time', 'Sessions'], sp.map(([g, l]) => [GROUP[g], hm(time(l)), l.length])],
      }),
    );
  cs.push(
    card({
      title: 'Highlights',
      body: `<div>${[
        streak.n > 1 && ['Longest streak', plural(streak.n, 'day'), `ending ${dFull(D.s0 + streak.i)}`],
        ['Biggest month', `${int(best[1] / 60)} h`, `${MON[+best[0].slice(5) - 1]} ${best[0].slice(0, 4)}`],
        ['Longest session', hm(long.min), `${long.nm}, ${dFull(D.s0 + long.i)}`],
        ['Sessions', int(D.ses.length), `since ${dFull(D.s0 + first)}`],
      ]
        .filter(Boolean)
        .map(
          ([n, v, s]) =>
            `<div class="ses" style="grid-template-columns:minmax(0,1fr) auto"><span class="n">${esc(n)}</span><span class="r">${esc(v)}</span><span class="d" style="grid-column:1/-1">${esc(s)}</span></div>`,
        )
        .join('')}</div>`,
      src,
    }),
  );
  return {
    side,
    say: [
      `${D.ses.some(s => s.est) ? 'About ' : ''}${int(totalHours(D.ses))} hours of training since ${years[0]}.`,
      `${int(D.mins.filter(Boolean).length)} days.`,
    ],
    facts: [plural(D.ses.length, 'session'), streak.n > 1 && `${int(streak.n)}-day streak`],
    cs,
  };
}
