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
function morningAfter(D, chosen, court) {
  const evening = new Set(chosen.filter(s => s.at >= 17 * 60 && !s.est).map(s => s.i)),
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
  const court = onCourt(D),
    short = D.ses.filter(s => s.g === 'tennis').length - court.length,
    v = viewOf('tennis'),
    from = court[0].i,
    span = spanOf(D, v.span, from),
    any = matching(D, court, v), // on any day, for the years side by side
    T = within(any, span),
    filters = filterBar('tennis', yearsOf(court), [['day'], ['long']]),
    cs = [],
    last = T.at(-1),
    yearOf = s => +s.d.slice(0, 4),
    hit = T.filter(s => s.shots),
    shots = roughly(hit, sum(hit.map(s => s.shots)), 1000),
    mixed = T.some(s => s.est),
    onlySwing = T.filter(s => s.sv).length,
    src = mixed ? logged(T) : WATCH + (onlySwing ? `, and ${plural(onlySwing, 'session')} only SwingVision has` : '');
  if (!T.length)
    return {
      ...{ say: [`No tennis ${span.said}`, v.day || v.long ? 'with these filters.' : 'yet.'], facts: [], cs, filters },
      none: 'Nothing matches. Choose a longer period, or clear the filters.',
    };

  /* time and shots */
  cs.push(timeCard(D, T, span, { all: any, from, title: 'Time on court', m: 'tennis', src, name: 'on court', shots: 1 }));
  const update = h('button', 'btn q s', court.some(s => s.shots) ? 'Update shots' : 'Add shot counts');
  update.type = 'button';
  update.dataset.do = 'swing';
  update.style.alignSelf = 'flex-start';
  update.style.zIndex = 1;
  if (hit.length > 3) {
    const most = Math.max(...hit.map(s => s.shots));
    cs.push(
      card({
        span: 2,
        title: 'Shots hit',
        m: 'tennis',
        big: num(shots, 'int', 'shots'),
        sub: `${int(sum(hit.map(s => s.shots)) / hit.length)} a session on average, over ${plural(hit.length, 'session')}`,
        tag: `Most: ${int(most)}`,
        src: hit.some(s => s.est) ? 'SwingVision and your tennis history' : 'Counted by SwingVision on the watch',
        body: [
          courtChart(D, hit, { label: 'Shots hit in each session', value: s => s.shots, min: 80, fmt: v => int(v) }),
          S.sample || S.pub ? null : update,
        ],
        table: () => [
          ['Day', 'Shots', 'Shots an hour'],
          hit
            .slice(-120)
            .reverse()
            .map(s => [dFull(D.s0 + s.i), int(s.shots), perHour(s) ?? '–']),
        ],
      }),
    );
  } else if (!court.some(s => s.shots) && (S.sample || D.d.sources.some(s => /swing ?vision/i.test(s.name))))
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

  /* the latest one, on the 3D court */
  cs.push(replayCard(D, last, T.length), coachCard());

  /* the last session, and the ones before it */
  const open = h('button', 'btn q s', 'Open in analyzer'),
    both = h('div', 'do');
  open.type = 'button';
  if (canPlay(last)) both.append(playButton(D, last, 'Watch the shots'));
  if (D.d.curve[last.id]) both.append(open);
  open.onclick = () => {
    S.sess = last.id;
    go('session');
  };
  const lastCard = card({
    title: last === court.at(-1) ? 'Last time on court' : 'Latest of these',
    m: 'tennis',
    tag: last.i > D.L - 7 ? D.when(last.i).replace(/^./, x => x.toUpperCase()) : '',
    big: num(last.min, 'hm'),
    sub: `${dFull(D.s0 + last.i)} at ${clock(last.at)}`,
    body: [
      tiles([
        ['Shots', last.shots ? int(last.shots) : null],
        ['Shots an hour', perHour(last)],
        ['Average heart rate', last.hr],
        ['Distance', last.km ? dist(last.km) : null],
        ['Active energy', last.kcal ? int(last.kcal) + ' kcal' : null],
      ]),
      both.childNodes.length ? both : null,
    ],
    src: last.est ? logged([last]) : !last.sv ? WATCH : S.pub ? 'SwingVision' : 'SwingVision. Not in your Apple Health export yet',
  });
  const years = yearsOf(any).map(y => ({ y, list: any.filter(s => yearOf(s) === y) })),
    top = Math.max(...years.map(o => time(o.list)));
  const yearCard =
    years.length > 1 &&
    card({
      title: 'Year by year',
      m: 'tennis',
      big: num(totalHours(any), 'int', 'hours in all'),
      sub: 'Tap a year to see only that one',
      body: `<div style="--k:38px;display:grid;gap:4px">${years
        .map(({ y, list }) => {
          const n = sum(list.map(s => s.shots || 0));
          return `<button type="button" class="hb pick" data-view="span" data-is="${y}" aria-pressed="${v.span === String(y)}" data-t="${esc(`${y}|${hm(time(list))}::|${list.length}::sessions${n ? `|${int(n)}::shots` : ''}`)}"><span class="k">${y}</span><span class="tr"><i style="width:${((time(list) / top) * 100).toFixed(1)}%"></i></span><b>${int(time(list) / 60)} h</b></button>`;
        })
        .join('')}</div>`,
      src: (any.some(s => s.est) ? logged(any) : WATCH) + (short ? `. ${plural(short, 'recording')} under 5 minutes left out` : ''),
      table: () => [
        ['Year', 'Time', 'Sessions', 'Shots'],
        years.map(({ y, list }) => [y, hm(time(list)), list.length, int(sum(list.map(s => s.shots || 0))) || '–']),
      ],
    });
  const list = h('div');
  T.slice(D.lim ? -12 : -5)
    .reverse()
    .forEach(s => list.append(sesRow(s, D)));
  const listCard = card({
    span: 2,
    title: 'Latest sessions',
    m: 'tennis',
    body: list,
    src: T.some(s => D.d.curve[s.id]) ? 'Tap a session to open it in the analyzer' : src,
  });

  /* how hard, and when */
  const beat = T.filter(s => s.hr);
  let beatCard, zoneCard;
  if (beat.length > 7)
    beatCard = card({
      span: 2,
      title: 'Heart rate on court',
      m: 'heart',
      big: num(avg(beat.map(s => s.hr)), 'int', 'bpm'),
      sub: `average over ${plural(beat.length, 'session')}`,
      tag: beat.length > 20 ? `Last 10: ${int(avg(beat.slice(-10).map(s => s.hr)))}` : '',
      src: beat.some(s => s.est) ? logged(beat) : WATCH,
      body: courtChart(D, beat, { label: 'Average heart rate in each session', value: s => s.hr, min: 20, fmt: v => int(v) + ' bpm' }),
      table: () => [
        ['Day', 'Average', 'Time'],
        beat
          .slice(-120)
          .reverse()
          .map(s => [dFull(D.s0 + s.i), s.hr + ' bpm', hm(s.min)]),
      ],
    });
  if (D.lim) {
    const z = [0, 0, 0, 0, 0];
    for (const s of T) if (s.z) s.z.forEach((x, k) => (z[k] += x / 60));
    if (sum(z) > 60)
      zoneCard = card({
        title: 'Time in zones',
        m: 'heart',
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
    sub: `is a typical start${v.day ? '' : `. ${PICKS.day[4 + busy][1]} are busiest`}`,
    body: `<div style="--k:38px;display:grid;gap:2px">${days.map((n, k) => row(DOW[(k + 1) % 7], n / days[busy], String(n), `${DOW[(k + 1) % 7]}|${n}::sessions`)).join('')}</div>`,
    src,
    table: () => [['Day', 'Sessions'], days.map((n, k) => [DOW[(k + 1) % 7], n])],
  });

  /* recovery and records */
  const after = morningAfter(D, T, court),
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
    whole = !v.day && !v.long, // a week or a run of days means nothing once some days are left out
    best = [
      most && ['Most shots', int(most.shots), dFull(D.s0 + most.i)],
      fast && ['Most shots an hour', int(perHour(fast)), dFull(D.s0 + fast.i)],
      ['Longest session', hm(long.min), dFull(D.s0 + long.i)],
      whole && big[1].length > 1 && ['Biggest week', hm(time(big[1])), `${plural(big[1].length, 'session')}, week of ${dFull(+big[0])}`],
      whole && streak.n > 1 && ['Most days in a row', int(streak.n), `ending ${dFull(D.s0 + streak.i)}`],
    ].filter(Boolean);
  const bestCard = card({
    span: zoneCard ? 2 : 1,
    title: span.k === 'all' && whole ? 'Personal bests' : 'Best of these',
    m: 'tennis',
    body: `<div>${best.map(([n, v, d]) => `<div class="ses" style="grid-template-columns:minmax(0,1fr) auto"><span class="n">${esc(n)}</span><span class="r">${esc(v)}</span><span class="d" style="grid-column:1/-1">${esc(d)}</span></div>`).join('')}</div>`,
    src: mixed ? logged(T) : hit.length ? 'Apple Watch and SwingVision' : WATCH,
  });
  /* five small cards and the list fill the rows evenly with zones (from heart rate) or without them */
  if (zoneCard) {
    cs.push(stack(1, lastCard, zoneCard), stack(1, yearCard, whenCard), listCard, beatCard, bestCard);
  } else cs.push(lastCard, yearCard, listCard, beatCard, whenCard, bestCard);
  cs.push(afterCard, everySession(D, T, ['day', 'at', 'min', 'shots', 'rate', 'hr', 'km', 'kcal'], src));
  const hours = totalHours(T);
  return {
    say: [
      `${mixed ? 'About ' : ''}${hours < 10 ? hm(time(T)) : int(hours) + ' hours'} on court ${span.said}.`,
      `${plural(T.length, 'session')}.`,
    ],
    facts: [`Last played ${D.when(court.at(-1).i)}`, hit.length > 3 && `${int(shots)} shots`, `${hm(time(T) / T.length)} a session`],
    ...{ cs, filters },
  };
};
