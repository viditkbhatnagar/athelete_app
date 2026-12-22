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

/* ===== the Tennis screen ===== */
/* a recording under five minutes is a false start, not a session */
const onCourt = D => D.ses.filter(s => s.g === 'tennis' && s.min >= 5);
const perHour = s => (s.shots && s.min >= 20 ? Math.round((s.shots / s.min) * 60) : null);
/* one dot per day on court, with the average of the sessions just before it running through them */
function courtChart(D, list, o) {
  const a = list[0].i,
    n = D.L - a + 1,
    w = list.length > 300 ? 30 : 8,
    v = new Array(n).fill(null),
    line = new Array(n).fill(null),
    seen = [];
  for (const s of list) v[s.i - a] = o.value(s);
  v.forEach((x, i) => {
    if (x == null) return;
    seen.push(x);
    if (seen.length >= w / 2) line[i] = avg(seen.slice(-w));
  });
  return lines({
    h: 170,
    label: o.label,
    min: o.min,
    gap: 75,
    snap: 1,
    s: [
      { n: 'that day', v, dots: 1, r: list.length > 300 ? 1.5 : 0 },
      { n: `average of ${w}`, v: line },
    ],
    x: i => dFull(D.s0 + a + i),
    xt: W => dateTicks(D.s0 + a, n, W),
    fmt: o.fmt,
  });
}
/* Nights after evening tennis against nights without it in the same weeks, so a season's trend does not pass for an effect.
   A gap smaller than twice its standard error is called level. Only recorded sessions can show an effect, so days filled in from the
   tennis history count for neither side. */
function morningAfter(D, court) {
  const evening = new Set(court.filter(s => s.at >= 17 * 60 && !s.est).map(s => s.i)),
    played = new Set(court.map(s => s.i)),
    near = (set, i) => seq(15, k => i - 7 + k).some(j => set.has(j)),
    free = new Set(seq(D.L, i => i).filter(i => !played.has(i) && near(evening, i))),
    side = (k, test) => seq(D.L, i => (test(i) ? D.at(k, i + 1) : null)).filter(v => v != null),
    stat = v => ({ n: v.length, m: avg(v), se: Math.sqrt(avg(v.map(x => (x - avg(v)) ** 2)) / v.length) });
  return [
    ['asleep', 'Sleep that night', hm],
    ['hrv', 'HRV next morning', v => int(v) + ' ms'],
    ['rhr', 'Resting heart rate next day', v => one(v) + ' bpm'],
  ]
    .map(([k, name, f]) => {
      const on = side(k, i => evening.has(i) && near(free, i)),
        off = side(k, i => free.has(i));
      if (on.length < 20 || off.length < 20) return null;
      const a = stat(on),
        b = stat(off),
        step = k === 'rhr' ? 10 : 1,
        d = Math.round(a.m * step) / step - Math.round(b.m * step) / step, // as shown, so the sum adds up on screen
        clear = Math.abs(a.m - b.m) > 2 * Math.hypot(a.se, b.se);
      return { name, on: f(a.m), off: f(b.m), gap: clear ? `so ${f(Math.abs(d))} ${d > 0 ? 'more' : 'less'}` : 'about level', n: a.n };
    })
    .filter(Boolean);
}
SCR.tennis = D => {
  const T = onCourt(D),
    short = D.ses.filter(s => s.g === 'tennis').length - T.length,
    L = D.L,
    cs = [],
    last = T.at(-1),
    today = ut(D.s0 + L),
    year = today.getUTCFullYear(),
    yearOf = s => +s.d.slice(0, 4),
    time = list => sum(list.map(s => s.min)),
    hit = T.filter(s => s.shots),
    fromSwing = T.filter(s => s.sv).length,
    mixed = T.some(s => s.est), // a total with filled-in days in it is no exact count, so it is rounded
    from = mixed ? logged(T) : WATCH + (fromSwing ? `, and ${plural(fromSwing, 'session')} only SwingVision has` : ''),
    now = T.filter(s => yearOf(s) === year),
    whole = D.s0 <= dn(`${year - 1}-01-01`), // a last year with months missing is no fair comparison
    then = whole ? T.filter(s => yearOf(s) === year - 1 && s.d.slice(5) <= isoOf(D.s0 + L).slice(5)) : [],
    listTable = list => () => [
      ['Day', 'Start', 'Time', 'Shots', 'Shots an hour', 'Heart rate', 'Distance'],
      list
        .slice()
        .reverse()
        .map(s => [
          dFull(D.s0 + s.i),
          clock(s.at),
          hm(s.min),
          s.shots ? int(s.shots) : '–',
          perHour(s) ?? '–',
          s.hr || '–',
          s.km ? dist(s.km) : '–',
        ]),
    ];

  /* time on court */
  const months = seq(24, k => {
      const d = new Date(Date.UTC(year, today.getUTCMonth() - 23 + k, 1)),
        key = d.toISOString().slice(0, 7),
        list = T.filter(s => s.d.startsWith(key));
      return {
        name: `${MON[d.getUTCMonth()]} ${d.getUTCFullYear()}`,
        m: d.getUTCMonth(),
        y: d.getUTCFullYear(),
        t: time(list),
        n: list.length,
        shots: sum(list.map(s => s.shots || 0)),
      };
    }),
    change = time(then) > 60 ? ((time(now) - time(then)) / time(then)) * 100 : null;
  cs.push(
    card({
      span: 2,
      title: 'Time on court',
      m: 'tennis',
      big: num(time(now) / 60, 'int', `hours in ${year}`),
      sub: `${plural(now.length, 'session')}${then.length ? `. ${int(time(then) / 60)} hours in ${then.length} by this date last year` : ''}`,
      tag: change == null ? '' : `${signed(change)}% on ${year - 1}`,
      src: from,
      body: bars({
        h: 150,
        label: 'Hours of tennis by month, last 24 months',
        v: months.map(m => m.t),
        hi: 23,
        steps: [60, 120, 300, 600, 1200],
        yf: v => v / 60 + ' h',
        fmt: hm,
        name: 'on court',
        more: i => [
          ['', months[i].n === 1 ? 'session' : 'sessions', String(months[i].n)],
          ...(months[i].shots ? [['', 'shots', int(months[i].shots)]] : []),
        ],
        x: i => months[i].name,
        xt: W => months.map((m, i) => [i, m.m ? MON[m.m] : String(m.y)]).filter((x, i) => months[i].m % (W < 420 ? 6 : 3) === 0),
      }),
      table: () => [
        ['Month', 'Time', 'Sessions', 'Shots'],
        months
          .slice()
          .reverse()
          .map(m => [m.name, hm(m.t), m.n, m.shots ? int(m.shots) : '–']),
      ],
    }),
  );

  /* shots */
  const update = h('button', 'btn q s', hit.length ? 'Update shots' : 'Add shot counts');
  update.type = 'button';
  update.dataset.do = 'swing';
  update.style.alignSelf = 'flex-start';
  update.style.zIndex = 1;
  if (hit.length > 3) {
    const most = hit.reduce((a, b) => (b.shots > a.shots ? b : a)),
      all = sum(hit.map(s => s.shots));
    cs.push(
      card({
        span: 2,
        title: 'Shots hit',
        m: 'tennis',
        big: num(mixed ? Math.round(all / 1000) * 1000 : all, 'int', 'shots'),
        sub: `${int(all / hit.length)} a session on average, over ${plural(hit.length, 'session')}`,
        tag: `Most: ${int(most.shots)}`,
        src: mixed ? 'SwingVision and your tennis history' : 'Counted by SwingVision on the watch',
        body: [
          courtChart(D, hit, {
            label: 'Shots hit in each session',
            value: s => s.shots,
            min: 80,
            fmt: v => int(v),
          }),
          S.sample || S.pub ? null : update,
        ],
        table: listTable(hit),
      }),
    );
  } else if (S.sample || D.d.sources.some(s => /swing ?vision/i.test(s.name)))
    cs.push(
      card({
        span: 2,
        title: 'Shots hit',
        m: 'tennis',
        sub: 'SwingVision counts your shots but doesn’t pass them to Apple Health. Copy your session list from its website once and they show up here.',
        body: update,
        src: 'Works on the free plan',
      }),
    );

  /* the last session, and the ones before it */
  const open = h('button', 'btn q s', 'Open in analyzer');
  open.type = 'button';
  open.style.alignSelf = 'flex-start';
  open.style.zIndex = 1;
  open.onclick = () => {
    S.sess = last.id;
    go('session');
  };
  const lastCard = card({
    title: 'Last time on court',
    m: 'tennis',
    tag: D.when(last.i).replace(/^./, x => x.toUpperCase()),
    big: num(last.min, 'hm'),
    sub: `${dDay(D.s0 + last.i)} at ${clock(last.at)}`,
    body: [
      tiles([
        ['Shots', last.shots ? int(last.shots) : null],
        ['Shots an hour', perHour(last)],
        ['Average heart rate', last.hr],
        ['Distance', last.km ? dist(last.km) : null],
        ['Active energy', last.kcal ? int(last.kcal) + ' kcal' : null],
      ]),
      D.d.curve[last.id] ? open : null,
    ],
    src: !last.sv ? WATCH : S.pub ? 'SwingVision' : 'SwingVision. Not in your Apple Health export yet',
  });
  const years = [...new Set(T.map(yearOf))].sort((a, b) => b - a).map(y => ({ y, list: T.filter(s => yearOf(s) === y) })),
    top = Math.max(...years.map(o => time(o.list)));
  const yearCard = card({
    title: 'Year by year',
    m: 'tennis',
    big: num(mixed ? Math.round(time(T) / 600) * 10 : time(T) / 60, 'int', 'hours in all'),
    sub: `${plural(T.length, 'session')} since ${MON[ut(D.s0 + T[0].i).getUTCMonth()]} ${yearOf(T[0])}`,
    body: `<div style="--k:38px;display:grid;gap:4px">${years
      .slice(0, 8)
      .map(({ y, list }) => {
        const shots = sum(list.map(s => s.shots || 0));
        return row(
          y,
          time(list) / top,
          `${int(time(list) / 60)} h`,
          `${y}|${hm(time(list))}::|${list.length}::sessions${shots ? `|${int(shots)}::shots` : ''}`,
        );
      })
      .join('')}</div>`,
    src: from + (short ? `. ${plural(short, 'recording')} under 5 minutes left out` : ''),
    table: () => [
      ['Year', 'Time', 'Sessions', 'Shots'],
      years.map(({ y, list }) => [y, hm(time(list)), list.length, int(sum(list.map(s => s.shots || 0))) || '–']),
    ],
  });
  const list = h('div');
  T.slice(D.lim ? -10 : -5)
    .reverse()
    .forEach(s => list.append(sesRow(s, D)));
  const listCard = card({
    span: 2,
    title: 'Latest sessions',
    m: 'tennis',
    body: list,
    src: T.some(s => D.d.curve[s.id]) ? 'Tap a session to open it in the analyzer' : from,
    table: listTable(T.slice(-60)),
  });

  /* how hard, and when */
  const beat = T.filter(s => s.hr);
  let beatCard, zoneCard;
  if (beat.length > 7) {
    const lately = avg(beat.slice(-10).map(s => s.hr)),
      before = beat.slice(-40, -10).map(s => s.hr),
      d = before.length > 9 ? lately - avg(before) : null;
    beatCard = card({
      span: 2,
      title: 'Heart rate on court',
      m: 'heart',
      big: num(lately, 'int', 'bpm'),
      sub: 'average of the last 10 sessions',
      tag:
        d == null
          ? ''
          : Math.abs(d) < 3
            ? 'Level with the 30 before'
            : `${int(Math.abs(d))} bpm ${d > 0 ? 'above' : 'below'} the 30 before`,
      src: WATCH,
      body: courtChart(D, beat, { label: 'Average heart rate in each session', value: s => s.hr, min: 20, fmt: v => int(v) + ' bpm' }),
      table: listTable(beat),
    });
  }
  if (D.lim) {
    const z = [0, 0, 0, 0, 0];
    for (const s of T) if (s.z && s.i > L - 365) s.z.forEach((x, k) => (z[k] += x / 60));
    if (sum(z) > 60)
      zoneCard = card({
        title: 'Time in zones',
        m: 'heart',
        tag: 'past year',
        big: num(((z[2] + z[3] + z[4]) / sum(z)) * 100, 'int', '% hard'),
        sub: 'share of tennis in zones 3 to 5',
        body: zoneRows(D, z, hShort),
        src: `Heart rate reserve, max ${D.hrMax}`,
        table: () => [['Zone', 'Beats a minute', 'Time'], z.map((v, i) => [i + 1, zoneName(D, i), hm(v)])],
      });
  }
  const days = seq(7, k => T.filter(s => dowM(D.s0 + s.i) === k).length),
    starts = T.map(s => s.at).sort((a, b) => a - b),
    busy = days.indexOf(Math.max(...days));
  const whenCard = card({
    title: 'Days and start time',
    m: 'tennis',
    big: num(starts[Math.floor(starts.length / 2)], 'clock'),
    sub: `is a typical start. ${['Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays', 'Sundays'][busy]} are busiest`,
    body: `<div style="--k:38px;display:grid;gap:2px">${days.map((n, k) => row(DOW[(k + 1) % 7], n / days[busy], String(n), `${DOW[(k + 1) % 7]}|${n}::sessions`)).join('')}</div>`,
    src: from,
    table: () => [['Day', 'Sessions'], days.map((n, k) => [DOW[(k + 1) % 7], n])],
  });

  /* recovery and records */
  const after = morningAfter(D, T),
    afterCard =
      after.length &&
      card({
        span: 4,
        title: 'The morning after',
        m: 'hrv',
        sub: 'After evening tennis, next to nights without it in the same weeks',
        body: `<dl class="tiles" style="grid-template-columns:repeat(auto-fit,minmax(210px,1fr))">${after
          .map(
            x =>
              `<div><dt>${esc(x.name)}</dt><dd>${esc(x.on)}</dd><span class="sub">${esc(x.off)} without tennis, ${esc(x.gap)}</span></div>`,
          )
          .join('')}</dl>`,
        src: `Averages over ${plural(Math.min(...after.map(x => x.n)), 'night')} or more. A pattern, not proof of cause`,
      });
  const long = T.reduce((a, b) => (b.min > a.min ? b : a)),
    most = hit.length > 3 && hit.reduce((a, b) => (b.shots > a.shots ? b : a)),
    fast = hit.filter(s => s.min >= 45 && !s.left && !s.est).reduce((a, b) => (!a || perHour(b) > perHour(a) ? b : a), null),
    weeks = {},
    on = new Set(T.map(s => s.i));
  let run = 0,
    streak = { n: 0 };
  for (let i = T[0].i; i <= last.i; i++) {
    run = on.has(i) ? run + 1 : 0;
    if (run > streak.n) streak = { n: run, i };
  }
  for (const s of T) {
    const w = D.s0 + s.i - dowM(D.s0 + s.i);
    (weeks[w] = weeks[w] || []).push(s);
  }
  const big = Object.entries(weeks).sort((a, b) => time(b[1]) - time(a[1]))[0],
    best = [
      most && ['Most shots', int(most.shots), dFull(D.s0 + most.i)],
      fast && ['Most shots an hour', int(perHour(fast)), dFull(D.s0 + fast.i)],
      ['Longest session', hm(long.min), dFull(D.s0 + long.i)],
      big[1].length > 1 && ['Biggest week', hm(time(big[1])), `${plural(big[1].length, 'session')}, week of ${dFull(+big[0])}`],
      streak.n > 1 && ['Most days in a row', String(streak.n), `ending ${dFull(D.s0 + streak.i)}`],
    ].filter(Boolean);
  const bestCard = card({
    span: zoneCard ? 2 : 1,
    title: 'Personal bests',
    m: 'tennis',
    body: `<div>${best.map(([n, v, d]) => `<div class="ses" style="grid-template-columns:minmax(0,1fr) auto"><span class="n">${esc(n)}</span><span class="r">${esc(v)}</span><span class="d" style="grid-column:1/-1">${esc(d)}</span></div>`).join('')}</div>`,
    src: mixed ? logged(T) : hit.length ? 'Apple Watch and SwingVision' : WATCH,
  });
  /* five small cards and the list fill the rows evenly with zones (from heart rate) or without them */
  if (zoneCard) {
    cs.push(stack(1, lastCard, zoneCard), stack(1, yearCard, whenCard), listCard, beatCard, bestCard);
  } else cs.push(lastCard, yearCard, listCard, beatCard, whenCard, bestCard);
  cs.push(afterCard);
  return {
    say: now.length
      ? [`${int(time(now) / 60)} hours on court in ${year}.`, `${plural(now.length, 'session')}.`]
      : [`No tennis yet in ${year}.`, `${plural(T.length, 'session')} in all.`],
    facts: [
      `Last played ${D.when(last.i)}`,
      `${plural(T.length, 'session')} since ${yearOf(T[0])}`,
      hit.length > 3 && `${int(mixed ? Math.round(sum(hit.map(s => s.shots)) / 1000) * 1000 : sum(hit.map(s => s.shots)))} shots`,
    ],
    cs,
  };
};
