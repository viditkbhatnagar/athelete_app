/* ===== cards and how they fill a screen ===== */
const FM = { int, one, two, hm, mmss, clock };
const num = (v, f = 'int', u = '') =>
  `<p class="big"><span data-n="${v}" data-f="${f}">${esc(FM[f](v))}</span>${u ? `<small>${esc(u)}</small>` : ''}</p>`;
function card(o) {
  const c = h('article', 'card' + (o.m ? ' m-' + o.m : ''));
  c._span = o.span || 1;
  c._grow = o.grow ?? c._span;
  c.innerHTML = `<header><h3>${esc(o.title)}</h3>${o.tag ? `<span class="pill ${o.tone || ''}">${esc(o.tag)}</span>` : ''}</header>${o.big || ''}${o.sub ? `<p class="sub">${esc(o.sub)}</p>` : ''}`;
  const b = h('div', 'body');
  for (const x of [].concat(o.body || [])) if (x) b.append(x.nodeType ? x : h('div', '', x));
  if (b.childNodes.length) c.append(b);
  if (o.src || o.table) {
    const f = h('footer', '', `${o.src ? `<span class="dot"></span><span class="src">${esc(o.src)}</span>` : '<span class="src"></span>'}`);
    if (o.table) {
      const t = h('button', 'tb', ic('table'));
      t.type = 'button';
      t.setAttribute('aria-pressed', 'false');
      t.setAttribute('aria-label', `Show ${o.title} as a table`);
      let box = null;
      t.onclick = () => {
        const on = t.getAttribute('aria-pressed') !== 'true';
        t.setAttribute('aria-pressed', on);
        if (on && !box) {
          const [hd, rows] = o.table();
          box = h(
            'div',
            'tbl',
            `<table><thead><tr>${hd.map(x => `<th>${esc(x)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(x => `<td>${esc(x ?? '')}</td>`).join('')}</tr>`).join('')}</tbody></table>`,
          );
          b.after(box);
        }
        b.hidden = on;
        if (box) box.hidden = !on;
      };
      f.append(t);
    }
    c.append(f);
  }
  return c;
}
const stack = (span, ...cs) => {
  cs = cs.filter(Boolean);
  if (cs.length < 2) {
    if (cs[0]) cs[0]._span = span;
    return cs[0];
  }
  const s = h('div', 'stack');
  s.append(...cs);
  s._span = span;
  s._grow = span;
  return s;
};
function lay(g) {
  // rows always end flush: a short row widens its roomiest card
  const W = g.clientWidth,
    C = W >= 960 ? 4 : W >= 560 ? 2 : 1,
    rows = [];
  let r = [],
    used = 0;
  for (const e of g.children) {
    const s = Math.min(C, e._span || 1);
    if (used + s > C) {
      rows.push(r);
      r = [];
      used = 0;
    }
    r.push([e, s]);
    used += s;
  }
  if (r.length) rows.push(r);
  const z = rows.at(-1),
    y = rows.at(-2);
  if (C === 4 && z?.length === 1 && z[0][1] === 1 && y?.length === 4) z.unshift(y.pop()); // no lone card: 4 + 1 becomes 3 + 2
  for (const q of rows) {
    const all = sum(q.map(x => x[1]));
    if (all < C) {
      if (q.every(x => x[1] === q[0][1]))
        q.forEach(x => {
          x[1] = C / q.length;
        });
      else {
        const m = q.reduce((a, x) => (x[0]._grow >= a[0]._grow ? x : a));
        m[1] += C - all;
      }
    }
    q.forEach(([e, s]) => {
      e.style.gridColumn = `span ${Math.round((s * 12) / C)}`;
    });
  }
}
const WATCH = 'Apple Watch',
  BOTH = 'iPhone and Apple Watch',
  HERE = 'Worked out here from Apple Health';
const logged = list => WATCH + (list.some(s => s.sv) ? ' and SwingVision' : '');
const seq = (n, f) => Array.from({ length: n }, (_, i) => f(i)),
  last = (D, k, n) => seq(Math.min(n, D.n), i => D.at(k, D.L - Math.min(n, D.n) + 1 + i));
const daysTable = (D, n, cols) => () => [
  ['Day', ...cols.map(c => c[0])],
  seq(Math.min(n, D.n), i => D.L - i).map(i => [
    D.day(i),
    ...cols.map(([, k, f]) => {
      const v = typeof k === 'function' ? k(i) : D.at(k, i);
      return v == null ? '–' : f(v);
    }),
  ]),
];
function vital(D, k, title, o) {
  // one reading over time, with the person's usual range behind it
  const n = Math.min(o.days || 90, D.n),
    a = D.L - n + 1,
    v = last(D, k, n),
    now = D.last(k, D.L, o.fresh || 21);
  if (!now || v.filter(x => x != null).length < 3) return null;
  const b = D.base(k, now.i),
    usual = b && o.band !== false,
    w7 = o.avg && D.week7(k),
    st = !usual ? 0 : w7 ? w7.st : now.v > b.m + b.sd * 1.05 ? 1 : now.v < b.m - b.sd * 1.05 ? -1 : 0,
    bandAt = usual ? seq(n, i => D.base(k, a + i) || null) : null,
    fv = o.fmt || o.f,
    tr = o.avg ? D.roll(k, 7).slice(a, D.L + 1) : null,
    head = o.avg ? (D.mean(k, D.L - 6, D.L)?.m ?? now.v) : now.v,
    old = !usual && D.last(k, now.i - 60);
  return card({
    span: o.span || 1,
    title,
    m: o.m,
    big: num(o.conv ? o.conv(head) : head, o.key, o.unit),
    sub:
      o.sub?.(now, b) ||
      (o.avg ? `7-day average. ${D.when(now.i).replace(/^./, x => x.toUpperCase())}: ${fv(now.v)}` : `latest reading, ${D.when(now.i)}`),
    tag: usual ? (st ? (st > 0 ? 'Above usual' : 'Below usual') : 'Usual range') : old ? `${signed(now.v - old.v, o.f)} in 2 months` : '',
    tone: usual ? (st === 0 ? 'good' : st > 0 === (o.up === 1) && o.up ? 'good' : 'warn') : '',
    src: o.src || WATCH,
    table: daysTable(D, n, [[title, k, fv]]),
    body: lines({
      h: o.h || 120,
      label: `${title}, last ${n} days`,
      min: o.min,
      gap: o.gap || 8,
      s: tr
        ? [
            { n: 'day', v, dots: 1 },
            { n: '7-day average', v: tr },
          ]
        : [{ n: '', v }],
      band:
        bandAt && bandAt.filter(Boolean).length > 3
          ? { lo: bandAt.map(x => x && x.m - x.sd), hi: bandAt.map(x => x && x.m + x.sd), n: 'usual' }
          : null,
      x: i => D.day(a + i),
      xt: W => dateTicks(D.s0 + a, n, W),
      yf: o.f,
      fmt: fv,
    }),
  });
}
const zoneName = (D, z) => (z === 0 ? `under ${D.lim[0]}` : z === 4 ? `${D.lim[3]} and up` : `${D.lim[z - 1]}–${D.lim[z] - 1}`);
const zoneRows = (D, z, t) => {
  const m = Math.max(...z, 1),
    all = sum(z) || 1;
  return (
    `<div class="m-heart" style="--k:112px">` +
    z
      .map((v, i) =>
        row(
          `${i + 1}\u2002${zoneName(D, i)}`,
          v / m,
          t(v),
          `Zone ${i + 1}, ${zoneName(D, i)} bpm|${t(v)}::|${int((v / all) * 100)}%::of the time`,
          'z' + (i + 1),
        ),
      )
      .join('') +
    '</div>'
  );
};
function sesRow(s, D, btn = !!D.d.curve[s.id]) {
  // only sessions that keep their curves open in the analyzer
  const e = h(
    btn ? 'button' : 'div',
    `ses m-${s.g}`,
    `<span class="av">${ic(s.g)}</span><span class="n">${esc(s.nm)}</span><span class="r">${travels(s) ? dist(s.km) : hm(s.min)}</span><span class="d">${D.day(s.i)}, ${clock(s.at)}</span><span class="r d">${travels(s) ? hm(s.min) : [s.shots && int(s.shots) + ' shots', s.hr && s.hr + ' bpm'].filter(Boolean).join(', ')}</span>`,
  );
  if (btn) {
    e.type = 'button';
    e.onclick = () => {
      S.sess = s.id;
      go('session');
    };
  }
  return e;
}
const tiles = a =>
  `<dl class="tiles">${a
    .filter(x => x && x[1] != null)
    .map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`)
    .join('')}</dl>`;
/* race phases, counted back from race day */
function phases(race, from) {
  const day = dn(race.date),
    out = [],
    taper = race.km >= 40 ? 3 : race.km >= 15 ? 2 : 1,
    plan = [
      ['Taper', taper],
      ['Peak', 3],
      ['Build', 8],
      ['Base', 99],
    ];
  let end = day;
  for (const [n, w] of plan) {
    const a = Math.max(from, end - w * 7);
    if (end > a) out.unshift({ n, a, b: end, wk: (end - a) / 7 });
    end = a;
    if (a <= from) break;
  }
  return out;
}
const nextRaces = (E, t = nowDay()) => E.races.filter(r => r.date && dn(r.date) >= t).sort((a, b) => (a.date < b.date ? -1 : 1));
const FAM = { 5: 'best 5 km', 10: 'best 10 km', hm: 'best half', 1: 'best 1 km' },
  KMS = { 1: 1, 5: 5, 10: 10, hm: 21.0975 };
function guess(D, km) {
  let g = null;
  for (const k of ['hm', 10, 5]) {
    const b = D.best(k, D.L - 120);
    if (!b || (KMS[k] > km * 1.02 && km < KMS[k] * 0.9)) continue;
    const t = b.t * (km / KMS[k]) ** 1.06;
    if (!g || Math.abs(Math.log(km / KMS[k])) < g.far) g = { t, k, b, far: Math.abs(Math.log(km / KMS[k])) };
  }
  return g;
} // Riegel's formula, from the nearest recent best

const SCR = {
  /* ---------------------------------------------------------------- Today */
  today(D) {
    const E = D.set,
      L = D.L,
      r = D.ready(L),
      w = D.week(L),
      cs = [],
      s = D.ses.at(-1),
      t = nowDay(),
      N = 14,
      a = L - N + 1;
    if (r) {
      const p = h(
          'div',
          'pair',
          `<div class="gauge">${ring(r.score, 100)}<p><span data-n="${r.score}">${r.score}</span><small>of 100</small></p></div><div style="--k:124px">${r.P.map(p => row(p.name, p.score / 100, p.now, `${p.name}|${p.now}::${p.late ? 'yesterday' : 'today'}|${p.usual}::|${int(W_READY[p.k] * 100)}%::of the score`)).join('')}</div>`,
        ),
        v = seq(N, i => D.ready(a + i)?.score ?? null);
      cs.push(
        card({
          span: 2,
          title: 'Readiness',
          m: 'ready',
          tag: r.tag,
          tone: r.tone,
          body: [
            p,
            bars({
              h: 74,
              left: 0,
              label: 'Readiness, last 14 days',
              v,
              hi: N - 1,
              x: i => D.day(a + i),
              name: 'readiness',
              xt: W => dateTicks(D.s0 + a, N, W * 0.8),
            }),
          ],
          src: 'This page’s own score, not Apple’s: HRV 35%, sleep 30%, resting heart rate 20%, load 15%',
          table: () => [['Signal', 'Now', 'Compared with', 'Points'], r.P.map(p => [p.name, p.now, p.usual, int(p.score)])],
        }),
      );
    }
    const goal = +E.weekMin,
      d = w.prev ? (w.tot - w.prev) / w.prev : null;
    cs.push(
      card({
        title: t - dowM(t) === D.s0 + w.a ? 'This week' : `Week of ${dShort(D.s0 + w.a)}`,
        m: 'run',
        big: num(w.tot, 'hm'),
        sub: `${plural(w.n, 'session')}. ${hm(w.prev)} by this point the week before`,
        tag: goal ? `${int((w.tot / goal) * 100)}% of ${hm(goal)}` : d == null ? '' : `${signed(d * 100)}% on the week before`,
        src: WATCH,
        body: bars({
          h: 120,
          left: 0,
          label: 'Training minutes by day this week',
          v: w.v,
          hi: w.k,
          x: i => D.day(w.a + i),
          name: 'training',
          fmt: hm,
          xt: seq(7, i => [i, 'MTWTFSS'[i]]),
        }),
        table: () => [['Day', 'Minutes'], w.v.map((v, i) => [D.day(w.a + i), int(v)])],
      }),
    );
    const nr = nextRaces(E)[0];
    if (nr) {
      const left = dn(nr.date) - t,
        ph = phases(nr, t)[0],
        g = nr.km && guess(D, +nr.km);
      cs.push(
        card({
          title: 'Race countdown',
          big: num(left, 'int', left === 1 ? 'day' : 'days'),
          sub: `${nr.name}, ${dFull(dn(nr.date))}`,
          tag: ph ? ph.n + ' phase' : 'Race day',
          body: tiles([
            ['Distance', nr.km ? dist(+nr.km) : null],
            ['Goal', nr.goal || null],
            ['On recent form', g ? 'about ' + mmss(g.t) : null],
            ['Weeks left', left > 6 ? int(left / 7) : null],
          ]),
          src: g ? `Estimate from your ${FAM[g.k]} on ${dShort(D.s0 + g.b.s.i)}` : 'From your race list',
        }),
      );
    } else if (!S.sample && !S.set.skip) cs.push(setupCard());
    if (s) {
      const c = curveOf(D, s),
        b = h('button', 'btn q s', 'Open in analyzer');
      b.type = 'button';
      b.style.alignSelf = 'flex-start';
      b.style.zIndex = 1;
      b.onclick = () => {
        S.sess = s.id;
        go('session');
      };
      cs.push(
        card({
          span: 2,
          title: 'Last workout',
          m: s.g,
          tag: D.when(s.i).replace(/^./, x => x.toUpperCase()),
          big: travels(s) ? num(s.km * U().k, s.km > 20 ? 'one' : 'two', U().n) : num(s.min, 'hm'),
          sub: `${s.nm}, ${dDay(D.s0 + s.i)} at ${clock(s.at)}`,
          src:
            (s.sv ? 'SwingVision' : D.d.sources[0]?.kind === 'watch' ? WATCH : 'Apple Health') +
            (c?.xy ? '. Route shown without its first and last 500 m' : ''),
          body: [
            tiles([
              travels(s) ? ['Time', hm(s.min)] : ['Distance', s.km ? dist(s.km) : null],
              [s.g === 'bike' ? 'Speed' : 'Pace', effort(s)],
              ['Shots', s.shots ? int(s.shots) : null],
              ['Average heart rate', s.hr],
              ['Active energy', s.kcal ? int(s.kcal) + ' kcal' : null],
              ['Climb', s.up ? s.up + ' m' : null],
            ]),
            c?.xy
              ? routeMap(c, s, 180)
              : c?.hr
                ? lines({
                    h: 130,
                    label: 'Heart rate during the last workout',
                    s: [{ n: 'bpm', v: c.hr, fill: 1 }],
                    min: 20,
                    x: i => mmss(i * c.step),
                    xt: W => ticks(0, s.min, 4, [5, 10, 15, 20, 30, 60, 120, 240]).map(m => [(m * 60) / c.step, m + ' min']),
                  })
                : null,
            c ? b : null,
          ],
        }),
      );
    }
    let act, stp;
    if (D.has('move')) {
      const i = D.last('move')?.i ?? L,
        q = [
          ['Move', 'move', 'moveG', 'kcal'],
          ['Exercise', 'ex', 'exG', 'min'],
          ['Stand', 'stand', 'standG', 'h'],
        ]
          .map(([n, k, g, u]) => [n, D.at(k, i), D.at(g, i), u])
          .filter(x => x[1] != null);
      const met = q.filter(x => x[2] && x[1] >= x[2]).length;
      act = card({
        title: 'Move, exercise, stand',
        m: 'run',
        tag: met === q.length ? 'All goals met' : `${met} of ${q.length} goals met`,
        tone: met === q.length ? 'good' : '',
        sub: D.when(i) === 'today' ? 'today so far' : D.when(i),
        body: `<div style="--k:68px;display:grid;gap:12px">${q.map(([n, v, g, u]) => row(n, g ? v / g : 0, `${int(v)}${g ? ` / ${int(g)}` : ''} ${u}`, `${n}|${int(v)} ${u}::so far|${g ? int(g) + ' ' + u : 'none'}::goal`)).join('')}</div>`,
        src: WATCH,
        table: daysTable(D, 30, [
          ['Move', 'move', int],
          ['Exercise', 'ex', int],
          ['Stand', 'stand', int],
        ]),
      });
    }
    if (D.has('steps')) {
      const v = last(D, 'steps', 14),
        m = D.mean('steps', L - 7, L - 1),
        sn = D.last('steps');
      stp = card({
        title: 'Steps',
        m: 'walk',
        big: num(sn.v),
        sub: (D.when(sn.i) === 'today' ? 'today so far' : D.when(sn.i)) + (m ? `. 7-day average ${int(m.m)}` : ''),
        src: BOTH + ', overlaps removed',
        body: bars({
          h: 100,
          left: 0,
          label: 'Steps, last 14 days',
          v,
          hi: v.length - 1,
          x: i => D.day(L - v.length + 1 + i),
          name: 'steps',
          xt: W => dateTicks(D.s0 + L - v.length + 1, v.length, W * 0.8),
        }),
        table: daysTable(D, 30, [
          ['Steps', 'steps', int],
          ['Distance', 'dist', v => dist(v)],
        ]),
      });
    }
    cs.push(stack(1, act, stp), stack(1, checkCard(E, t), weightCard(D)));
    if (S.hist.length > 1 && !S.sample) {
      const [p, q] = S.hist.slice(-2),
        ch = changes(p, q);
      if (ch.length)
        cs.push(
          card({
            span: 2,
            title: 'Biggest changes since your last update',
            tag: 'since ' + dShort(dn(p.pulled.slice(0, 10))),
            body: `<div>${ch.map(c => `<div class="ses" style="grid-template-columns:minmax(0,1fr) auto"><span class="n">${esc(c.name)}</span><span class="r">${esc(c.now)}</span><span class="d">was ${esc(c.was)}</span><span class="r d">${c.d > 0 ? 'up' : c.d < 0 ? 'down' : 'level'}</span></div>`).join('')}</div>`,
            src: 'Your last two exports',
          }),
        );
    }
    const sl = D.at('asleep', L),
      hv = D.at('hrv', L) ?? D.at('hrv', L - 1);
    return {
      say: r
        ? t - D.s0 - L > 1
          ? [`On ${D.day(L)}`, `readiness was ${r.score}.`]
          : [r.say, `Readiness is ${r.score}.`]
        : [t - D.s0 - L > 1 ? `The week of ${dShort(D.s0 + w.a)}:` : 'Here is your week so far.', `${hm(w.tot)} of training.`],
      facts: [sl != null && `Slept ${hm(sl)}`, hv != null && `HRV ${int(hv)} ms`, `${plural(w.n, 'session')} this week`],
      cs,
    };
  },

  /* ---------------------------------------------------------------- Health */
  health(D) {
    const E = D.set,
      L = D.L,
      cs = [],
      nt = D.last('asleep', L, 10),
      goal = E.sleepH * 60,
      N = Math.min(14, D.n),
      a = L - N + 1;
    if (nt) {
      const i = nt.i,
        seg = D.d.seg[isoOf(D.s0 + i)],
        gap = nt.v - goal,
        g = k => D.at(k, i),
        pc = k => (g(k) == null ? null : `${hm(g(k))}, ${int((g(k) / nt.v) * 100)}%`);
      cs.push(
        card({
          span: 2,
          title: D.when(i) === 'today' ? 'Last night' : `Night to ${D.day(i)}`,
          m: 'sleep',
          big: num(nt.v, 'hm'),
          sub: `${clock(g('bed'))} to ${clock(g('wake'))}`,
          tag: Math.abs(gap) < 8 ? 'On target' : gap > 0 ? `${hm(gap)} over target` : `${hm(-gap)} short of ${hm(goal)}`,
          tone: gap > -20 ? 'good' : gap > -75 ? 'warn' : 'bad',
          src: WATCH,
          body: [
            seg && seg.some(s => s[2] === 3 || s[2] === 4) ? hypno(seg) : null,
            tiles([
              ['Deep', pc('deep')],
              ['REM', pc('rem')],
              ['Core', pc('core')],
              ['Awake', g('awake') != null ? hm(g('awake')) : null],
            ]),
          ],
          table: () => [
            ['Stage', 'From', 'To', 'Length'],
            (seg || []).map(([s, d, k]) => [(STAGES.find(x => x[0] === k) || STAGES[2])[1], clock(s), clock(s + d), hm(d)]),
          ],
        }),
      );
      const staged = D.has('deep'),
        v7 = D.mean('asleep', L - 6, L),
        pr = D.mean('asleep', L - 34, L - 7);
      cs.push(
        card({
          span: 2,
          title: 'Sleep, last 14 nights',
          m: 'sleep',
          big: v7 ? num(v7.m, 'hm') : '',
          sub: '7-night average',
          tag:
            !v7 || !pr
              ? ''
              : Math.abs(v7.m - pr.m) < 5
                ? 'Level with last month'
                : `${hm(Math.abs(v7.m - pr.m))} ${v7.m > pr.m ? 'above' : 'below'} last month`,
          src: WATCH,
          body: [
            bars({
              h: 170,
              label: 'Sleep by night, last 14 nights',
              steps: [120, 180, 240],
              yf: v => v / 60 + ' h',
              fmt: hm,
              x: i => 'Night to ' + D.day(a + i),
              xt: W => dateTicks(D.s0 + a, N, W),
              ref: { v: goal, n: `Target ${hm(goal)}` },
              ...(staged
                ? {
                    stack: [
                      { n: 'Deep', cls: 's3', v: last(D, 'deep', N) },
                      { n: 'Core', cls: 's2', v: last(D, 'core', N) },
                      { n: 'REM', cls: 's4', v: last(D, 'rem', N) },
                    ],
                  }
                : { v: last(D, 'asleep', N), hi: N - 1, name: 'asleep' }),
            }),
            staged
              ? '<div class="key"><span><i class="sq s3"></i>Deep</span><span><i class="sq s2"></i>Core</span><span><i class="sq s4"></i>REM</span></div>'
              : null,
          ],
          table: daysTable(D, 30, [
            ['Asleep', 'asleep', hm],
            ['Deep', 'deep', hm],
            ['REM', 'rem', hm],
            ['Core', 'core', hm],
            ['Awake', 'awake', hm],
          ]),
        }),
      );
    }
    cs.push(
      vital(D, 'hrv', 'Heart rate variability', {
        span: 2,
        m: 'hrv',
        key: 'int',
        f: int,
        fmt: v => one(v) + ' ms',
        unit: 'ms',
        avg: 1,
        up: 1,
        min: 14,
        h: 170,
      }),
      vital(D, 'rhr', 'Resting heart rate', {
        span: 2,
        m: 'heart',
        key: 'int',
        f: int,
        fmt: v => int(v) + ' bpm',
        unit: 'bpm',
        avg: 1,
        up: -1,
        min: 8,
        h: 170,
      }),
    );
    if (nt) {
      const lo = last(D, 'bed', N),
        hi = last(D, 'wake', N),
        b = lo.filter(v => v != null),
        m = avg(b),
        sd = Math.sqrt(avg(b.map(v => (v - m) ** 2)));
      if (b.length > 3)
        cs.push(
          card({
            span: 2,
            title: 'Bedtime and waking',
            m: 'sleep',
            big: num(m, 'clock'),
            sub: `asleep by, on average. Up at ${clock(avg(hi.filter(v => v != null)))}`,
            tag: `±${int(sd)} min`,
            tone: sd < 35 ? 'good' : sd < 65 ? 'warn' : 'bad',
            src: WATCH,
            body: spans({
              h: 160,
              label: 'Bedtime and waking time, last 14 nights',
              lo,
              hi,
              x: i => 'Night to ' + D.day(a + i),
              xt: W => dateTicks(D.s0 + a, N, W),
            }),
            table: daysTable(D, 30, [
              ['Asleep', 'bed', clock],
              ['Awake', 'wake', clock],
            ]),
          }),
        );
    }
    const tb = D.last('temp', L, 10),
      tbase = tb && D.base('temp', tb.i);
    cs.push(
      vital(D, 'vo2', 'Cardio fitness (VO₂ max)', { m: 'run', key: 'one', f: one, days: 365, fresh: 200, gap: 90, band: false, min: 3 }),
      vital(D, 'resp', 'Breaths a minute, asleep', { m: 'sleep', key: 'one', f: one, days: 30, min: 2 }),
      vital(D, 'temp', 'Wrist temperature, asleep', {
        m: 'heart',
        key: 'one',
        f: one,
        unit: '°C',
        days: 30,
        min: 1,
        sub: tbase ? () => `${signed(tb.v - tbase.m, one)} °C against your usual` : null,
      }),
      vital(D, 'spo2', 'Blood oxygen', { m: 'swim', key: 'int', f: int, unit: '%', days: 30, min: 4, up: 1 }),
      vital(D, 'hrr', 'Heart rate recovery, 1 min', {
        m: 'heart',
        key: 'int',
        f: int,
        unit: 'bpm',
        days: 180,
        gap: 30,
        fresh: 60,
        band: false,
        min: 8,
        up: 1,
      }),
      vital(D, 'whr', 'Walking heart rate', { m: 'heart', key: 'int', f: int, unit: 'bpm', days: 90, min: 8, up: -1 }),
      weightCard(D),
    );
    const h7 = D.mean('hrv', L - 6, L),
      rr = D.mean('rhr', L - 6, L),
      dv = D.week7('hrv');
    return {
      say: [
        nt ? `You slept ${hm(nt.v)}${D.when(nt.i) === 'today' ? '' : ` on the night to ${D.day(nt.i)}`}.` : 'No sleep recorded lately.',
        !dv ? '' : !dv.st ? 'HRV is in its usual range.' : `HRV is ${int(Math.abs(dv.pct))}% ${dv.st > 0 ? 'above' : 'below'} your usual.`,
      ],
      facts: [
        h7 && `HRV ${int(h7.m)} ms this week`,
        rr && `Resting heart rate ${int(rr.m)} bpm`,
        D.last('vo2') && `VO₂ max ${one(D.last('vo2').v)}`,
      ],
      cs,
      none: 'This export holds no sleep, HRV or resting heart rate. Wearing the watch at night fills this screen.',
    };
  },

  /* ---------------------------------------------------------------- Workouts */
  workouts(D) {
    const L = D.L,
      two = D.ses.filter(s => s.i > L - 14),
      cs = [],
      tm = sum(two.map(s => s.min)),
      prev = sum(D.ses.filter(s => s.i > L - 28 && s.i <= L - 14).map(s => s.min));
    const list = h('div');
    (two.length ? two : D.ses.slice(-6))
      .slice()
      .reverse()
      .slice(0, 9)
      .forEach(s => list.append(sesRow(s, D)));
    if (D.ses.length)
      cs.push(
        card({
          span: 2,
          title: two.length ? 'Last two weeks' : 'Latest sessions',
          tag: plural(two.length, 'session'),
          body: list,
          src: 'Tap a session to open it in the analyzer',
          table: () => [
            ['Day', 'Session', 'Time', 'Distance', 'Heart rate', 'Load'],
            two
              .slice()
              .reverse()
              .map(s => [D.day(s.i), s.nm, hm(s.min), s.km ? dist(s.km) : '–', s.hr || '–', int(s.load)]),
          ],
        }),
      );
    const n = Math.min(120, D.n),
      a = L - n + 1,
      ch = D.fit[L] - (D.fit[L - 28] ?? D.fit[0]);
    const wk = seq(12, i => {
      const w = D.week(Math.max(0, L - (11 - i) * 7));
      return { a: w.a, t: w.tot, n: sum(seq(7, k => (D.on[w.a + k] || []).length)) };
    });
    cs.push(
      stack(
        2,
        card({
          span: 2,
          title: 'Load and fitness',
          m: 'run',
          big: num(D.fit[L], 'int'),
          sub: 'fitness, your 42-day average load',
          tag: Math.abs(ch) < 1 ? 'Level over 4 weeks' : `${signed(ch)} in 4 weeks`,
          src: HERE + ': minutes × heart rate zone',
          body: [
            lines({
              h: 150,
              label: 'Fitness and fatigue, last 120 days',
              zero: 1,
              s: [
                { n: 'Fatigue, 7-day load', v: D.fat.slice(a), cls: 'm' },
                { n: 'Fitness, 42-day load', v: D.fit.slice(a) },
              ],
              x: i => D.day(a + i),
              xt: W => dateTicks(D.s0 + a, n, W),
            }),
            '<div class="key"><span><i></i>Fitness, 42 days</span><span><i style="background:var(--ink3)"></i>Fatigue, 7 days</span></div>',
          ],
          table: daysTable(D, 60, [
            ['Load', i => D.load[i], int],
            ['Fitness', i => D.fit[i], int],
            ['Fatigue', i => D.fat[i], int],
          ]),
        }),
        card({
          span: 2,
          title: 'Training each week',
          m: 'run',
          tag: `${hm(avg(wk.slice(0, 11).map(w => w.t)))} on average`,
          src: WATCH,
          body: bars({
            h: 130,
            label: 'Training time by week, last 12 weeks',
            v: wk.map(w => w.t),
            hi: 11,
            steps: [60, 120, 180, 240, 300],
            yf: v => v / 60 + ' h',
            fmt: hm,
            name: 'training',
            more: i => [['', 'sessions', String(wk[i].n)]],
            x: i => 'Week of ' + D.day(wk[i].a),
            xt: W => wk.map((w, i) => [i, dShort(D.s0 + w.a)]).filter((x, i) => (11 - i) % (W < 400 ? 4 : 2) === 0),
          }),
          table: () => [
            ['Week of', 'Time', 'Sessions'],
            wk
              .slice()
              .reverse()
              .map(w => [D.day(w.a), hm(w.t), w.n]),
          ],
        }),
      ),
    );
    const by = {};
    D.ses
      .filter(s => s.i > L - 90)
      .forEach(s => {
        const o = by[s.g] || (by[s.g] = { t: 0, n: 0, km: 0 });
        o.t += s.min;
        o.n++;
        o.km += s.km || 0;
      });
    const sp = Object.entries(by).sort((x, y) => y[1].t - x[1].t),
      all = sum(sp.map(x => x[1].t)) || 1;
    if (sp.length)
      cs.push(
        card({
          title: 'Split between sports',
          tag: 'last 90 days',
          big: num(all / 60, 'int', 'hours'),
          body: `<div style="--k:78px;display:grid;gap:6px">${sp.map(([g, o]) => `<div class="m-${g}">${row(GROUP[g], o.t / sp[0][1].t, hShort(o.t), `${GROUP[g]}|${hm(o.t)}::in 90 days|${o.n}::sessions${o.km > 1 ? '|' + dist(o.km) + '::' : ''}|${int((o.t / all) * 100)}%::of your time`)}</div>`).join('')}</div>`,
          src: WATCH,
          table: () => [
            ['Sport', 'Time', 'Sessions', 'Distance'],
            sp.map(([g, o]) => [GROUP[g], hm(o.t), o.n, o.km > 1 ? dist(o.km) : '–']),
          ],
        }),
      );
    if (D.lim) {
      const z = D.zones(L - 27, L),
        t = sum(z);
      if (t > 20)
        cs.push(
          card({
            title: 'Time in heart rate zones',
            m: 'heart',
            tag: 'last 28 days',
            big: num(((z[0] + z[1]) / t) * 100, 'int', '% easy'),
            sub: 'share of time in zones 1 and 2',
            body: zoneRows(D, z, hShort),
            src: `Heart rate reserve, max ${D.hrMax} from ${D.hrFrom}`,
            table: () => [['Zone', 'Beats a minute', 'Time'], z.map((v, i) => [i + 1, zoneName(D, i), hm(v)])],
          }),
        );
    }
    const lift = D.ses.filter(s => s.g === 'lift');
    if (lift.length) {
      const v = seq(8, i => {
          const w = D.week(Math.max(0, L - (7 - i) * 7));
          return { a: w.a, t: sum(lift.filter(s => s.i >= w.a && s.i < w.a + 7).map(s => s.min)) };
        }),
        m = lift.filter(s => s.i > L - 28);
      cs.push(
        card({
          span: 2,
          title: 'Strength sessions',
          m: 'lift',
          big: num(m.length, 'int', 'in 4 weeks'),
          sub: m.length
            ? `${hm(avg(m.map(s => s.min)))} each on average${m.some(s => s.hr) ? `, ${int(avg(m.filter(s => s.hr).map(s => s.hr)))} bpm` : ''}`
            : 'none lately',
          src: 'Apple Watch logs lifting time and heart rate, not sets or weights',
          body: bars({
            h: 110,
            left: 0,
            label: 'Strength minutes by week, last 8 weeks',
            v: v.map(x => x.t),
            hi: 7,
            fmt: hm,
            name: 'lifting',
            x: i => 'Week of ' + D.day(v[i].a),
            xt: W => v.map((w, i) => [i, dShort(D.s0 + w.a)]).filter((x, i) => (7 - i) % (W < 380 ? 3 : 1) === 0),
          }),
          table: () => [
            ['Day', 'Session', 'Time', 'Heart rate'],
            lift
              .slice(-20)
              .reverse()
              .map(s => [D.day(s.i), s.nm, hm(s.min), s.hr || '–']),
          ],
        }),
      );
    }
    return {
      say: [`${plural(two.length, 'session')} in two weeks.`, `${hm(tm)} in all.`],
      facts: [
        prev && `${signed(((tm - prev) / prev) * 100)}% on the two weeks before`,
        `Longest ${two.length ? hm(Math.max(...two.map(s => s.min))) : '–'}`,
        sp[0] && `Mostly ${GROUP[sp[0][0]].toLowerCase()}`,
      ],
      cs,
      none: 'No workouts in this export. Start one in the Workout app on your watch and it will show here after your next update.',
    };
  },

  /* ---------------------------------------------------------------- Workout analyzer */
  session(D) {
    const C = D.d.curve,
      ok = D.ses.filter(s => C[s.id]),
      s =
        (S.sess && C[S.sess] && D.byId.get(S.sess)) ||
        ok.filter(s => s.i > D.L - 45 && C[s.id].v && (s.g === 'run' || s.g === 'bike')).sort((a, b) => b.min - a.min)[0] ||
        ok.at(-1);
    if (!s)
      return { say: ['Nothing to analyze yet.', ''], cs: [], none: 'Record a workout with your Apple Watch, then load a new export.' };
    const c = curveOf(D, s),
      k = ok.indexOf(s),
      side = h(
        'div',
        'do',
        `<button type="button" class="btn q i" aria-label="Earlier session" ${k < 1 ? 'disabled' : ''}>${ic('left')}</button><label class="fld"><span class="vh">Session</span><select id="pick" style="max-width:240px;border-radius:21px">${ok
          .slice()
          .reverse()
          .map(
            x =>
              `<option value="${x.id}" ${x === s ? 'selected' : ''}>${esc(`${D.day(x.i)}, ${x.nm}, ${travels(x) ? dist(x.km) : hm(x.min)}`)}</option>`,
          )
          .join(
            '',
          )}</select></label><button type="button" class="btn q i" aria-label="Later session" ${k > ok.length - 2 ? 'disabled' : ''}>${ic('right')}</button>`,
      ),
      set = x => {
        S.sess = x.id;
        render();
      };
    side.children[0].onclick = () => set(ok[k - 1]);
    side.children[2].onclick = () => set(ok[k + 1]);
    $('select', side).onchange = e => set(D.byId.get(e.target.value));
    const cs = [],
      dr = drift(s, c),
      u = U(),
      sp = c[u.n];
    cs.push(
      card({
        span: c.xy ? 3 : 4,
        grow: 3,
        title: [c.hr && 'Heart rate', c.v && (s.g === 'bike' ? 'speed' : 'pace'), c.el && 'elevation']
          .filter(Boolean)
          .join(', ')
          .replace(/^./, x => x.toUpperCase()),
        tag: 'Insight only',
        body: curves3(c, s, D),
        src: WATCH + (c.el ? ', height from GPS' : ''),
        table: () => [
          ['Time', ...(c.hr ? ['Heart rate'] : []), ...(c.v ? [s.g === 'bike' ? 'Speed' : 'Pace'] : []), ...(c.el ? ['Height'] : [])],
          seq(Math.ceil((c.hr || c.v).length / 5), i => i * 5).map(i => [
            mmss(i * c.step),
            ...(c.hr ? [c.hr[i] ?? '–'] : []),
            ...(c.v ? [c.v[i] > 40 ? (s.g === 'bike' ? one(c.v[i] * 0.036 * u.k) : mmss((u.m * 100) / c.v[i])) : '–'] : []),
            ...(c.el ? [int(c.el[i]) + ' m'] : []),
          ]),
        ],
      }),
    );
    const facts = card({
      title: 'The session',
      m: s.g,
      tag: s.left ? 'Left running' : s.nm,
      tone: s.left ? 'warn' : '',
      body: tiles([
        ['Time', hm(s.min)],
        ['Distance', s.km ? dist(s.km) : null],
        [s.g === 'bike' ? 'Speed' : 'Pace', effort(s)],
        ['Shots', s.shots ? int(s.shots) : null],
        ['Shots an hour', perHour(s)],
        ['Average', s.hr ? s.hr + ' bpm' : null],
        ['Peak', s.mx ? s.mx + ' bpm' : null],
        ['Climb', s.up ? s.up + ' m' : null],
        ['Energy', s.kcal ? int(s.kcal) + ' kcal' : null],
        ['Cadence', s.cad ? s.cad + ' spm' : null],
        ['Power', s.pw ? s.pw + ' W' : null],
        ['Stride', s.str ? two(s.str) + ' m' : null],
        ['Effort', s.ef ? `${s.ef} of 10` : null],
        ['Air', s.air != null ? s.air + ' °C' : null],
      ]),
      src: s.left ? `Recorded for ${hm(s.left)}. Only the minutes with a raised heart rate are counted` : WATCH,
    });
    if (c.xy)
      cs.push(
        stack(
          1,
          card({ title: 'Route', m: s.g, body: routeMap(c, s, 230), src: 'GPS outline without a location. First and last 500 m left out' }),
          facts,
        ),
      );
    else cs.push(facts);
    if (sp?.length > 1) {
      const f = Math.min(...sp.map(x => x[0] / x[2])),
        w = Math.max(...sp.map(x => x[0] / x[2])),
        full = sp.filter(x => x[2] === 1),
        best = full.indexOf(full.reduce((a, b) => (b[0] < a[0] ? b : a), full[0]));
      const box = h(
        'div',
        '',
        `<div class="splits${sp.length > 10 ? ' two-up' : ''}" style="--n:${Math.ceil(sp.length / 2)}">${sp
          .map(([t, hr, p], i) => {
            const pc = t / p,
              val = s.g === 'bike' ? one(3600 / pc) : mmss(pc),
              k = p < 1 ? one(i + p) : i + 1;
            return `<div class="hb" data-t="${esc(`${u.n} ${k}|${val}::${s.g === 'bike' ? u.n + '/h' : '/' + u.n}${hr ? `|${hr} bpm::average` : ''}`)}"><span class="k">${k}</span><span class="tr"><i style="width:${clamp(32 + (68 * (w - pc)) / (w - f || 1), 4, 100).toFixed(1)}%${i === best ? ';--c:var(--hi)' : ''}"></i></span><b>${val}</b><span class="k">${hr ?? ''}</span></div>`;
          })
          .join('')}</div>`,
      );
      cs.push(
        card({
          span: 2,
          title: `Splits by ${u.n === 'km' ? 'kilometre' : 'mile'}`,
          m: s.g,
          tag: full.length ? `Fastest: ${u.n} ${best + 1}` : '',
          body: box,
          src: `${s.g === 'bike' ? 'Speed' : 'Pace per ' + u.n} and average heart rate`,
          table: () => [
            [u.n, s.g === 'bike' ? 'Speed' : 'Pace', 'Heart rate'],
            sp.map(([t, hr, p], i) => [p < 1 ? two(i + p) : i + 1, s.g === 'bike' ? one(3600 / (t / p)) : mmss(t / p), hr ?? '–']),
          ],
        }),
      );
    }
    if (s.z) {
      const z = s.z.map(x => x / 60),
        t = sum(z),
        top = z.indexOf(Math.max(...z));
      cs.push(
        card({
          title: 'Time in zones',
          m: 'heart',
          tag: `Mostly zone ${top + 1}`,
          big: num(t ? (z[top] / t) * 100 : 0, 'int', '%'),
          body: zoneRows(D, z, v => mmss(v * 60)),
          src: `Heart rate reserve, max ${D.hrMax}`,
          table: () => [['Zone', 'Beats a minute', 'Time'], z.map((v, i) => [i + 1, zoneName(D, i), mmss(v * 60)])],
        }),
      );
    }
    if (dr)
      cs.push(
        card({
          title: 'Heart rate drift',
          m: 'heart',
          tag: 'Insight only',
          big: num(Math.abs(dr.pct), 'one', dr.pct < 0 ? '% better late on' : '%'),
          sub: dr.say,
          body: `<div style="--k:82px;display:grid;gap:4px">${row('First half', dr.a.hr / dr.top, `${dr.a.hr} bpm`, `First half|${dr.a.hr} bpm::|${dr.a.v}::`)}${row('Second half', dr.b.hr / dr.top, `${dr.b.hr} bpm`, `Second half|${dr.b.hr} bpm::|${dr.b.v}::`)}</div><p class="sub">${dr.a.v ? `${dr.a.v}, then ${dr.b.v}` : ''}</p>`,
          src: 'Compares both halves after a 5-minute warm-up',
        }),
      );
    return {
      side,
      say: [
        `${s.nm}, ${travels(s) ? dist(s.km) : hm(s.min)}.`,
        dr
          ? Math.abs(dr.pct) < 5
            ? 'Heart rate held steady.'
            : dr.pct > 0
              ? `Heart rate drifted ${one(dr.pct)}%.`
              : 'You got more efficient.'
          : s.hr
            ? `Averaged ${s.hr} bpm.`
            : '',
      ],
      facts: [dDay(D.s0 + s.i) + ' at ' + clock(s.at), effort(s), s.ef && `Effort ${s.ef} of 10`],
      cs,
    };
  },

  /* ---------------------------------------------------------------- Plan calendar */
  calendar(D) {
    const E = D.set,
      t = nowDay(),
      m = S.month || (S.month = { y: ut(t).getUTCFullYear(), m: ut(t).getUTCMonth() }),
      a = Date.UTC(m.y, m.m, 1) / DAYMS,
      z = Date.UTC(m.y, m.m + 1, 0) / DAYMS,
      from = a - dowM(a),
      to = z + 6 - dowM(z),
      has = Object.values(E.week || {}).some(Boolean),
      plan = d => (has && d >= (E.weekAt || t) - 6 ? E.week[dowM(d)] : null),
      side = h(
        'div',
        'do',
        `<button type="button" class="btn q i" aria-label="Month before">${ic('left')}</button><button type="button" class="btn q">Today</button><button type="button" class="btn q i" aria-label="Month after">${ic('right')}</button>`,
      ),
      mv = k => {
        const d = new Date(Date.UTC(m.y, m.m + k, 1));
        S.month = { y: d.getUTCFullYear(), m: d.getUTCMonth() };
        render();
      };
    side.children[0].onclick = () => mv(-1);
    side.children[1].onclick = () => {
      S.month = null;
      render();
    };
    side.children[2].onclick = () => mv(1);
    const g = h(
        'div',
        'cal',
        DOW.slice(1)
          .concat('Sun')
          .map(x => `<span class="h">${x}</span>`)
          .join('') +
          seq(to - from + 1, i => from + i)
            .map(d => {
              const i = d - D.s0,
                on = D.on[i] || [],
                es = D.estOn.get(d),
                p = plan(d),
                rc = E.races.filter(r => r.date === isoOf(d));
              return `<div class="c${d < a || d > z ? ' out' : ''}${d === t ? ' now' : ''}"${on.length || p || es ? ` tabindex="0" data-t="${esc(dFull(d) + on.map(s => `|${hm(s.min)}::${s.nm}`).join('') + (es ? `|about ${hm(es.min)}::tennis, estimated` : '') + (p ? `|${p[1] ? hm(+p[1]) : 'any'}::planned: ${p[0]}` : ''))}"` : ''}><span>${ut(d).getUTCDate()}</span>${rc.map(r => `<span class="l" style="background:var(--btn);color:var(--btnink)">${esc(r.name)}</span>`).join('')}${on.map(s => `<span class="l m-${s.g}">${int(s.min)}<span class="u"> min</span></span>`).join('')}${es ? `<span class="l e m-tennis">~${int(es.min)}<span class="u"> min</span></span>` : ''}${p ? `<span class="p">${esc(p[0])}</span>` : ''}</div>`;
            })
            .join(''),
      ),
      mo = sum(seq(z - a + 1, k => D.mins[a + k - D.s0] || 0)),
      nrun = sum(seq(z - a + 1, k => (D.on[a + k - D.s0] || []).length)),
      me = sum(seq(z - a + 1, k => D.estOn.get(a + k)?.min || 0));
    const cs = [
      card({
        span: 4,
        title: `${['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][m.m]} ${m.y}`,
        tag: `${hm(mo)} logged${me ? `, about ${int(me / 60)} h estimated` : ''}`,
        body: [
          g,
          '<div class="key"><span><i class="sq" style="background:color-mix(in srgb,var(--c) 30%,transparent)"></i>Minutes logged</span>' +
            (has ? '<span><i class="sq" style="border:1px solid var(--ink2);background:none"></i>Planned</span>' : '') +
            (me ? '<span><i class="sq" style="border:1px dashed var(--ink2);background:none"></i>Tennis, estimated</span>' : '') +
            '</div>',
        ],
        src: has ? 'Apple Watch, and your weekly plan' : WATCH,
        table: () => [
          ['Day', 'Logged', 'Planned'],
          seq(z - a + 1, k => a + k).map(d => [
            dDay(d),
            (D.on[d - D.s0] || []).map(s => `${s.nm} ${hm(s.min)}`).join(', ') || '–',
            plan(d)?.[0] || '–',
          ]),
        ],
      }),
    ];
    const nr = nextRaces(E)[0],
      wa = D.s0 + D.L - dowM(D.s0 + D.L) - 28,
      wz = nr ? dn(nr.date) : t + 70,
      wks = seq(Math.ceil((wz - wa + 1) / 7), i => wa + i * 7),
      tot = w => sum(seq(7, k => D.mins[w + k - D.s0] || 0)),
      pt = sum(
        Object.values(E.week || {})
          .filter(Boolean)
          .map(x => +x[1] || 0),
      ),
      mx = Math.max(pt, ...wks.map(tot), 60),
      ph = nr ? phases(nr, t) : [];
    const st = h(
      'div',
      'wks',
      wks
        .map(w => {
          const v = tot(w),
            now = t >= w && t < w + 7,
            rc = nr && dn(nr.date) >= w && dn(nr.date) < w + 7,
            p = ph.find(q => w + 3 >= q.a && w + 3 < q.b);
          return `<div tabindex="0" class="${now ? 'now' : ''}${rc ? ' rday' : ''}" data-t="${esc(`Week of ${dDay(w)}` + (w <= t ? `|${hm(v)}::logged` : '') + (pt && w + 6 >= t ? `|${hm(pt)}::planned` : '') + (p && w + 6 >= t ? `|${p.n}::phase` : '') + (rc ? `|${nr.name}::race` : ''))}"><i style="--f:${((v / mx) * 100).toFixed(0)}%"></i>${ut(w).getUTCDate() < 8 || w === wa ? dShort(w) : ut(w).getUTCDate()}</div>`;
        })
        .join(''),
    );
    if (!S.pub)
      cs.push(
        card({
          span: 4,
          title: nr ? `Every week to ${nr.name}` : 'The weeks ahead',
          tag: nr ? `${plural(Math.max(0, Math.ceil((dn(nr.date) - t) / 7)), 'week')} to go` : '',
          body: st,
          src: nr ? 'Filled weeks show time logged' : 'Add a race and this runs to race day',
        }),
      );
    if (!has && mine()) {
      const b = h('button', 'btn', 'Set a weekly plan');
      b.type = 'button';
      b.onclick = () => openSetup('week');
      b.style.alignSelf = 'flex-start';
      cs.push(
        card({
          span: 4,
          title: 'Your weekly plan',
          sub: 'Say what each weekday is for, and it appears here next to what you logged.',
          body: b,
        }),
      );
    }
    const w0 = t - dowM(t),
      due = seq(dowM(t) + 1, k => plan(w0 + k)).filter(Boolean).length,
      did = seq(dowM(t) + 1, k => plan(w0 + k) && (D.on[w0 + k - D.s0] || []).length).filter(Boolean).length;
    return {
      side,
      say: has
        ? [`${did} of ${due} planned days done this week.`, `${hm(tot(w0))} logged.`]
        : [`${plural(nrun, 'session')} in ${MON[m.m]}.`, `${hm(mo)} logged.`],
      facts: [
        nr && `${dn(nr.date) - t} days to ${nr.name}`,
        has && pt && `${hm(pt)} planned a week`,
        has && plan(t) && `Today: ${plan(t)[0]}`,
      ],
      cs,
    };
  },

  /* ---------------------------------------------------------------- Race plan */
  races(D) {
    const E = D.set,
      t = nowDay(),
      up = nextRaces(E),
      cs = [],
      w = D.week(D.L),
      has = Object.values(E.week || {}).some(Boolean);
    const list = h(
      'div',
      '',
      up
        .map(r => {
          const d = dn(r.date),
            ph = phases(r, t),
            tot = Math.max(1, d - t),
            g = r.km && guess(D, +r.km),
            gs = secsOf(r.goal);
          return `<div class="race"><p><b>${esc(r.name)}</b><span class="sub">${dFull(d)}, ${plural(d - t, 'day')} to go</span></p><div class="lane">${ph.map(p => `<div class="f${['Base', 'Build', 'Peak', 'Taper'].indexOf(p.n)}" style="flex:${(p.b - p.a) / tot}" tabindex="0" data-t="${esc(`${p.n}|${dShort(p.a)} to ${dShort(p.b)}::|${one(p.wk)}::weeks`)}">${(p.b - p.a) / tot > 0.11 ? p.n : ''}</div>`).join('')}</div>${tiles(
            [
              ['Distance', r.km ? dist(+r.km) : null],
              ['Goal', r.goal ? r.goal + (gs && r.km ? `, ${paceOf(gs, +r.km)}` : '') : null],
              ['On recent form', g ? `about ${mmss(g.t)}` : null],
              ['Against goal', g && gs ? (g.t <= gs ? `${mmss(gs - g.t)} inside` : `${mmss(g.t - gs)} to find`) : null],
            ],
          )}</div>`;
        })
        .join(''),
    );
    if (up.length)
      cs.push(
        card({
          span: 4,
          title: 'Races and phases',
          tag: plural(up.length, 'race'),
          body: list,
          src: 'Phases count back from race day: taper 1 to 3 weeks, peak 3, build 8. “On recent form” uses Riegel’s formula and your best run efforts of the last 4 months',
          table: () => [['Race', 'Date', 'Distance', 'Goal'], up.map(r => [r.name, r.date, r.km ? dist(+r.km) : '–', r.goal || '–'])],
        }),
      );
    const add = h('div');
    add.append(raceForm());
    cs.push(card({ span: up.length ? 1 : 2, grow: 1, title: up.length ? 'Add another race' : 'Add your first race', body: add }));
    if (D.lim) {
      const z = D.zones(D.L - 27, D.L);
      cs.push(
        card({
          span: up.length ? 1 : 2,
          title: 'My zones',
          m: 'heart',
          tag: 'last 28 days',
          body: zoneRows(D, z, hShort),
          src: `Same method as Apple Watch: resting ${int(D.rest)}, max ${D.hrMax} from ${D.hrFrom}. Highest recorded ${D.peak || '–'}`,
          table: () => [['Zone', 'Beats a minute', 'Time'], z.map((v, i) => [i + 1, zoneName(D, i), hm(v)])],
        }),
      );
    }
    const wk = h(
      'div',
      '',
      seq(7, k => {
        const i = w.a + k,
          on = D.on[i] || [],
          p = has ? E.week[k] : null;
        return `<div class="hb" style="--k:40px;grid-template-columns:40px minmax(0,1fr) auto"><span class="k">${DOW[(k + 1) % 7]}</span><span>${esc(p ? p[0] : on.map(s => s.nm).join(', ') || 'Rest')}</span><b>${on.length ? hm(sum(on.map(s => s.min))) : D.s0 + i >= t && p?.[1] ? `<span class="sub">${hm(+p[1])} planned</span>` : '–'}</b></div>`;
      }).join(''),
    );
    cs.push(
      card({
        title: t - dowM(t) === D.s0 + w.a ? 'This week' : `Week of ${dShort(D.s0 + w.a)}`,
        tag: `${hm(w.tot)} done`,
        body: wk,
        src: has ? 'Your plan and Apple Watch' : WATCH,
      }),
    );
    const be = [
      [1, '1 km'],
      [5, '5 km'],
      [10, '10 km'],
      ['hm', 'Half marathon'],
    ]
      .map(([k, n]) => [n, D.best(k, D.L - 365), D.best(k, 0), KMS[k]])
      .filter(x => x[1]);
    if (be.length)
      cs.push(
        card({
          title: 'Fastest efforts',
          m: 'run',
          tag: 'past year',
          body: `<div>${be.map(([n, b, all, km]) => `<div class="ses" style="grid-template-columns:minmax(0,1fr) auto"><span class="n">${n}</span><span class="r">${mmss(b.t)}</span><span class="d">${dFull(D.s0 + b.s.i)}</span><span class="r d">${paceOf(b.t, km)}</span></div>`).join('')}</div>`,
          src: 'Best stretch inside any run, from the watch’s distance log',
          table: () => [
            ['Distance', 'Time', 'Pace', 'Day'],
            be.map(([n, b, , km]) => [n, mmss(b.t), paceOf(b.t, km), dFull(D.s0 + b.s.i)]),
          ],
        }),
      );
    const r = up[0];
    return {
      say: r
        ? [`${plural(dn(r.date) - t, 'day')} to ${r.name}.`, `You’re in the ${phases(r, t)[0]?.n.toLowerCase() || 'race'} phase.`]
        : [
            'No race on the calendar yet.',
            D.lim && D.best(5, 0) ? 'Your zones and best efforts are ready.' : 'Add one and the phases fill in.',
          ],
      facts: [r?.goal && `Goal ${r.goal}`, `${hm(sum(D.mins.slice(-28)) / 4)} a week lately`, be[1] && `Best 5 km ${mmss(be[1][1].t)}`],
      cs,
    };
  },

  /* ---------------------------------------------------------------- Year in review */
  year(D) {
    const cur = ut(D.s0 + D.L).getUTCFullYear(),
      yrs = [...new Set([...D.ses, ...D.est].map(s => +s.d.slice(0, 4)).concat(cur))].sort();
    const y = S.year && yrs.includes(S.year) ? S.year : cur,
      a = Date.UTC(y, 0, 1) / DAYMS,
      z = Date.UTC(y, 11, 31) / DAYMS,
      ss = D.ses.filter(s => D.s0 + s.i >= a && D.s0 + s.i <= z),
      side = h('div', 'do'),
      cs = [];
    if (yrs.length > 1)
      yrs.slice(-7).forEach(v => {
        const b = h('button', 'btn s' + (v === y ? '' : ' q'), String(v));
        b.type = 'button';
        b.setAttribute('aria-pressed', v === y);
        b.onclick = () => {
          S.year = v;
          render();
        };
        side.append(b);
      });
    const val = d => D.mins[d - D.s0] || 0,
      on = d => D.on[d - D.s0] || [],
      end = Math.min(z, D.s0 + D.L),
      beg = Math.max(a, D.first),
      len = end - beg + 1,
      days = seq(Math.max(0, len), i => beg + i),
      act = days.filter(d => val(d) > 0).length,
      es = D.est.filter(s => +s.d.slice(0, 4) === y),
      et = sum(es.map(s => s.min)),
      tot = sum(ss.map(s => s.min));
    let run = 0,
      best = 0,
      bestEnd = 0;
    for (const d of days) {
      run = val(d) > 0 ? run + 1 : 0;
      if (run > best) {
        best = run;
        bestEnd = d;
      }
    }
    const wk = {};
    for (const d of days) {
      const w = d - dowM(d);
      wk[w] = (wk[w] || 0) + val(d);
    }
    const bw = Object.entries(wk).sort((p, q) => q[1] - p[1])[0],
      long = ss.slice().sort((p, q) => q.min - p.min)[0],
      far = ss.filter(s => s.g === 'run' && s.km).sort((p, q) => q.km - p.km)[0],
      km = sum(ss.filter(s => s.g === 'run').map(s => s.km || 0)),
      ride = sum(ss.filter(s => s.g === 'bike').map(s => s.km || 0));
    let rg = 0,
      rb = 0;
    for (const d of days) {
      const i = d - D.s0,
        v = D.at('move', i),
        g = D.at('moveG', i);
      rg = v != null && g && v >= g ? rg + 1 : 0;
      rb = Math.max(rb, rg);
    }
    const thin = beg > a + 7 ? `Your data starts on ${dFull(beg)}, so earlier squares are blank rather than rest days.` : '';
    cs.push(
      card({
        span: 4,
        title: `Every day of ${y}`,
        m: 'run',
        tag: es.length ? `${act} recorded days, ${es.length} estimated` : `${act} training days`,
        body: [
          heat(
            a,
            z,
            d => (d < beg || d > D.s0 + D.L ? 0 : val(d) || D.estOn.get(d)?.min || 0),
            d =>
              d < beg || d > end
                ? [['', '', d > end ? 'Still to come' : 'No data']]
                : on(d).length
                  ? on(d).map(s => ['', s.nm, hm(s.min)])
                  : D.estOn.has(d)
                    ? [['', 'tennis, estimated', 'about ' + hm(D.estOn.get(d).min)]]
                    : [['', '', 'No workout']],
            `Training minutes for every day of ${y}`,
            d => !val(d) && D.estOn.has(d),
          ),
          `<div class="key hm-k"><span>Less</span>${['--track', 34, 58, 80, 100].map((p, i) => `<i class="sq" style="width:12px;height:12px;background:${i ? `color-mix(in srgb,var(--hi) ${p}%,var(--ring))` : 'var(--track)'}"></i>`).join('')}<span>More minutes</span>${es.length ? '<span><i class="sq e" style="width:12px;height:12px;background:var(--hi)"></i>Fainter: estimated</span>' : ''}${thin ? `<span>${esc(thin)}</span>` : ''}</div>`,
        ],
        src: logged(ss),
        table: () => [
          ['Week of', 'Time'],
          Object.entries(wk)
            .reverse()
            .map(([w, v]) => [dDay(+w), hm(v)]),
        ],
      }),
    );
    const mon = seq(12, i => sum(ss.filter(s => ut(D.s0 + s.i).getUTCMonth() === i).map(s => s.min))),
      mm = mon.indexOf(Math.max(...mon));
    cs.push(
      card({
        span: 2,
        title: 'Hours by month',
        m: 'run',
        big: num(tot / 60, 'int', es.length ? 'hours recorded' : 'hours'),
        sub: es.length ? `and about ${int(et / 60)} hours of tennis estimated` : tot ? `most in ${MON[mm]}: ${hm(mon[mm])}` : '',
        body: bars({
          h: 150,
          label: `Training hours by month in ${y}`,
          ...(es.length
            ? {
                stack: [
                  { n: 'recorded', cls: 's3', v: mon },
                  { n: 'estimated', cls: 's3 e', v: seq(12, i => sum(es.filter(s => +s.d.slice(5, 7) === i + 1).map(s => s.min))) },
                ],
              }
            : { v: mon, hi: mm }),
          steps: [120, 300, 600, 1200, 1800],
          yf: v => v / 60 + ' h',
          fmt: hm,
          name: 'training',
          x: i => `${MON[i]} ${y}`,
          xt: W => MON.map((n, i) => [i, W < 330 ? n[0] : n]),
        }),
        src: logged(ss),
        table: () => [
          ['Month', 'Time', 'Sessions'],
          mon.map((v, i) => [MON[i], hm(v), ss.filter(s => ut(D.s0 + s.i).getUTCMonth() === i).length]),
        ],
      }),
    );
    let sport, zcard;
    const by = {};
    ss.forEach(s => {
      const o = by[s.g] || (by[s.g] = { t: 0, n: 0 });
      o.t += s.min;
      o.n++;
    });
    const sp = Object.entries(by).sort((p, q) => q[1].t - p[1].t);
    if (sp.length > (S.pub ? 1 : 0))
      sport = card({
        title: 'Hours by sport',
        body: `<div style="--k:78px;display:grid;gap:8px">${sp.map(([g, o]) => `<div class="m-${g}">${row(GROUP[g], o.t / sp[0][1].t, hShort(o.t), `${GROUP[g]}|${hm(o.t)}::|${o.n}::sessions`)}</div>`).join('')}</div>`,
        src: logged(ss),
        table: () => [['Sport', 'Time', 'Sessions'], sp.map(([g, o]) => [GROUP[g], hm(o.t), o.n])],
      });
    const yz = D.lim ? D.zones(beg - D.s0, end - D.s0) : [];
    if (sum(yz) > 60)
      zcard = card({
        title: 'Time in zones',
        m: 'heart',
        body: zoneRows(D, yz, hShort),
        src: `Using today’s zones, max ${D.hrMax}`,
        table: () => [['Zone', 'Beats a minute', 'Time'], yz.map((v, i) => [i + 1, zoneName(D, i), hm(v)])],
      });
    cs.push(stack(1, sport, zcard));
    const hl = [
      best > 1 && ['Longest streak', `${best} days`, `ending ${dShort(bestEnd)}`],
      bw && bw[1] > 0 && ['Biggest week', hm(bw[1]), `week of ${dShort(+bw[0])}`],
      long && ['Longest session', hm(long.min), `${long.nm}, ${D.day(long.i)}`],
      rb > 1 && ['Move goal streak', `${rb} days`, 'in a row'],
      km > 1 && ['Run in all', dist(km), far ? `longest ${dist(far.km)}` : ''],
      ride > 1 && ['Ridden in all', dist(ride), ''],
    ].filter(Boolean);
    if (hl.length)
      cs.push(
        card({
          title: 'Highlights',
          body: `<div>${hl.map(([n, v, s]) => `<div class="ses" style="grid-template-columns:minmax(0,1fr) auto"><span class="n">${esc(n)}</span><span class="r">${esc(v)}</span><span class="d" style="grid-column:1/-1">${esc(s)}</span></div>`).join('')}</div>`,
          src: logged(ss),
        }),
      );
    const done = D.set.races
        .filter(r => r.date?.startsWith(y) && dn(r.date) <= D.s0 + D.L)
        .map(r => ({ r, s: (D.on[dn(r.date) - D.s0] || []).slice().sort((p, q) => (q.km || 0) - (p.km || 0))[0] }))
        .filter(x => x.s),
      top = done.sort((p, q) => q.s.load - p.s.load)[0],
      star = top?.s || ss.filter(s => D.d.curve[s.id]).sort((p, q) => q.load - p.load)[0];
    if (star) {
      const c = curveOf(D, star),
        b = h('button', 'btn q s', 'Open in analyzer');
      b.type = 'button';
      b.style.alignSelf = 'flex-start';
      b.style.zIndex = 1;
      b.onclick = () => {
        S.sess = star.id;
        go('session');
      };
      cs.push(
        card({
          span: 4,
          title: top ? 'Race of the year' : 'Hardest recent session',
          m: star.g,
          tag: D.day(star.i),
          big: travels(star) ? num(star.km * U().k, 'one', U().n) : num(star.min, 'hm'),
          sub: top ? top.r.name : `${star.nm}. Races you add show here once you’ve run them`,
          body: [
            tiles([
              travels(star) ? ['Time', mmss(star.s)] : ['Distance', star.km ? dist(star.km) : null],
              [star.g === 'bike' ? 'Speed' : 'Pace', effort(star)],
              ['Average heart rate', star.hr],
              ['Peak', star.mx],
              ['Load', int(star.load)],
            ]),
            c?.hr
              ? lines({
                  h: 120,
                  label: 'Heart rate through the session',
                  min: 20,
                  s: [{ n: 'bpm', v: c.hr, fill: 1 }],
                  x: i => mmss(i * c.step),
                  xt: W => ticks(0, star.min, 5, [5, 10, 15, 20, 30, 60, 120, 240]).map(m => [(m * 60) / c.step, m + ' min']),
                })
              : null,
            c ? b : null,
          ],
          src: logged(ss),
        }),
      );
    }
    return {
      side,
      say: es.length
        ? [
            `${y}: ${!tot ? 'nothing' : tot < 600 ? hm(tot) : int(tot / 60) + ' hours'} recorded.`,
            `About ${int(et / 60)} ${tot ? 'more' : 'hours'} estimated.`,
          ]
        : [`${y}: ${tot < 600 ? hm(tot) : int(tot / 60) + ' hours'} of training.`, `${act} of ${plural(len, 'day')}.`],
      facts: [plural(ss.length, 'session'), km > 1 && `${dist(km)} run`, best > 1 && `${best}-day streak`],
      cs,
      none: `No workouts recorded in ${y}.`,
    };
  },

  /* ---------------------------------------------------------------- Nutrition */
  food(D) {
    const E = D.set,
      L = D.L,
      now = D.last('protein', L, 30) || D.last('kcal', L, 30),
      i = now ? now.i : L,
      F = [
        ['Protein', 'protein', 'g'],
        ['Carbs', 'carbs', 'g'],
        ['Fat', 'fat', 'g'],
      ],
      T = E.food,
      cs = [],
      how = card({
        title: 'How food gets here',
        body: '<p class="sub">Apple Health has no food diary of its own. Log meals in any app that writes nutrition to Apple Health, allow it under Health, Sharing, Apps, and the next export carries it here.</p>',
        src: 'No food app? Turn this screen off in Setup',
      });
    if (!now) return { say: ['No food logged in Apple Health yet.', ''], facts: [], cs: [how] };
    const kc = D.at('kcal', i),
      any = F.some(([, k]) => +T[k]);
    cs.push(
      card({
        span: 2,
        title: i === L ? 'Today’s macros' : `Macros on ${D.day(i)}`,
        big: kc != null ? num(kc, 'int', T.kcal ? `of ${int(T.kcal)} kcal` : 'kcal') : '',
        tag: any ? '' : 'No targets set',
        body: `<div style="--k:64px;display:grid;gap:12px">${F.map(([n, k, u]) => {
          const v = D.at(k, i) || 0,
            g = +T[k] || Math.max(v, D.mean(k, i - 7, i)?.m || 1);
          return `<div class="m-${k}">${row(n, v / g, `${int(v)}${+T[k] ? ` / ${int(T[k])}` : ''} ${u}`, `${n}|${int(v)} g::eaten|${+T[k] ? int(T[k]) + ' g::target' : ''}`)}</div>`;
        }).join('')}</div>`,
        src: 'Food records in Apple Health',
        table: daysTable(D, 14, [
          ['kcal', 'kcal', int],
          ['Protein', 'protein', int],
          ['Carbs', 'carbs', int],
          ['Fat', 'fat', int],
        ]),
      }),
    );
    const v = seq(7, k => D.at('protein', L - 6 + k)),
      m = avg(v.filter(x => x != null));
    if (m)
      cs.push(
        card({
          span: 1,
          grow: 2,
          title: 'Protein, last 7 days',
          m: 'protein',
          big: num(m, 'int', 'g a day'),
          sub: D.last('weight') ? `${one(m / D.last('weight').v)} g per kg of body weight` : '',
          body: bars({
            h: 130,
            label: 'Protein by day, last 7 days',
            v,
            hi: 6,
            fmt: x => int(x) + ' g',
            name: 'protein',
            x: k => D.day(L - 6 + k),
            xt: W => seq(7, k => [k, DOW[ut(D.s0 + L - 6 + k).getUTCDay()]]),
            ref: +T.protein ? { v: +T.protein, n: `Target ${T.protein} g` } : null,
          }),
          src: 'Food records in Apple Health',
        }),
      );
    const kv = last(D, 'kcal', 14);
    if (kv.filter(x => x != null).length > 2)
      cs.push(
        card({
          span: 4,
          title: 'Calories, last 14 days',
          big: num(avg(kv.filter(x => x != null)), 'int', 'kcal a day'),
          body: bars({
            h: 150,
            label: 'Calories by day, last 14 days',
            v: kv,
            hi: kv.length - 1,
            name: 'kcal',
            x: k => D.day(L - kv.length + 1 + k),
            xt: W => dateTicks(D.s0 + L - kv.length + 1, kv.length, W),
            ref: +T.kcal ? { v: +T.kcal, n: `Target ${int(T.kcal)}` } : null,
          }),
          src: 'Food records in Apple Health',
          table: daysTable(D, 30, [['kcal', 'kcal', int]]),
        }),
      );
    cs.splice(2, 0, how);
    return {
      say: [
        `${int(m || 0)} g of protein a day this week.`,
        +T.protein ? (m >= T.protein * 0.95 ? 'On target.' : `${int(T.protein - m)} g short of target.`) : 'Set a target in Setup.',
      ],
      facts: [kc != null && `${int(kc)} kcal ${i === L ? 'today' : 'on ' + D.day(i)}`, D.at('fiber', i) && `Fibre ${D.at('fiber', i)} g`],
      cs,
    };
  },

  /* ---------------------------------------------------------------- Coach's memory */
  memory(D) {
    const E = D.set,
      N = [],
      K = [],
      push = o => N.push(o) - 1,
      ses = D.ses.slice(-64),
      sid = {};
    ses.forEach(s => {
      sid[s.id] = push({
        kind: 'session',
        title: `${s.nm}, ${D.day(s.i)}`,
        sub: [hm(s.min), s.km && dist(s.km), s.hr && s.hr + ' bpm'].filter(Boolean).join(', '),
        g: s.g,
        w: s.load,
      });
    });
    const lastG = {};
    ses.forEach(s => {
      if (lastG[s.g] != null) K.push([lastG[s.g], sid[s.id]]);
      lastG[s.g] = sid[s.id];
    });
    const late = g =>
        ses
          .filter(s => s.g === g)
          .slice(-3)
          .map(s => sid[s.id]),
      big = E.big ? push({ kind: 'plan', title: 'What would make it a great year', sub: E.big }) : null,
      gi = E.goals.map(x => push({ kind: 'plan', title: 'Goal', sub: x })),
      ri = nextRaces(E).map(r =>
        push({ kind: 'plan', title: r.name, sub: `${dFull(dn(r.date))}${r.goal ? ', goal ' + r.goal : ''}`, g: r.sport }),
      ),
      wi = Object.entries(E.week || {})
        .filter(x => x[1])
        .map(([k, v]) =>
          push({
            kind: 'plan',
            title: `${DOW[(+k + 1) % 7]}: ${v[0]}`,
            sub: v[1] ? hm(+v[1]) + ' planned' : '',
            g: /run|interval|tempo/i.test(v[0])
              ? 'run'
              : /ride|bike|cycl/i.test(v[0])
                ? 'bike'
                : /swim/i.test(v[0])
                  ? 'swim'
                  : /tennis/i.test(v[0])
                    ? 'tennis'
                    : /strength|lift|gym|core/i.test(v[0])
                      ? 'lift'
                      : 'other',
          }),
        ),
      ni = E.notes.map(x => push({ kind: 'note', title: 'Note', sub: x }));
    if (big != null) [...gi, ...ri].forEach(i => K.push([big, i]));
    ri.forEach(i => {
      gi.forEach(j => K.push([i, j]));
      late(N[i].g || 'run').forEach(j => K.push([i, j]));
    });
    wi.forEach(i => {
      late(N[i].g).forEach(j => K.push([i, j]));
      if (ri[0] != null) K.push([i, ri[0]]);
    });
    ni.forEach((i, q) => {
      K.push([i, gi[q % (gi.length || 1)] ?? big ?? late('run')[0] ?? 0]);
    });
    const cs = [
        card({
          span: 3,
          grow: 3,
          title: 'Everything on file, linked',
          tag: `${N.length} dots`,
          body: [
            cloudOf(
              N,
              K.filter(l => l[0] != null && l[1] != null && l[0] !== l[1]),
            ),
            '<div class="key"><span><i class="sq" style="border-radius:50%;background:var(--ink)"></i>Sessions</span><span><i class="sq" style="background:var(--ink);border-radius:1px"></i>Notes</span><span><i class="sq" style="border-radius:50%;background:var(--acc)"></i>Goals, races and plan</span></div>',
          ],
          src: 'Your last 64 sessions and what you’ve told this page',
        }),
      ],
      nb = h('div');
    const li = (t, k, i) =>
      `<div class="li"><span class="x">${esc(t)}<small>${k}</small></span>${S.sample ? '' : `<button type="button" class="mini" data-rm="${k === 'Goal' ? 'goals' : 'notes'}" data-i="${i}" aria-label="Remove">${ic('x')}</button>`}</div>`;
    nb.innerHTML = `<div style="max-height:300px;overflow:auto">${E.big ? `<div class="li"><span class="x">${esc(E.big)}<small>A great year</small></span></div>` : ''}${E.goals.map((x, i) => li(x, 'Goal', i)).join('')}${E.notes.map((x, i) => li(x, 'Note', i)).join('')}</div><form class="add" style="margin-top:12px"><label class="fld">Add something worth remembering<input id="newnote" maxlength="200" placeholder="Left calf gets tight after hills" autocomplete="off"></label><button class="btn q s" style="justify-self:start">Save note</button></form>`;
    $('form', nb).onsubmit = e => {
      e.preventDefault();
      const v = $('#newnote', nb).value.trim();
      if (!v) return;
      S.set.notes = [...S.set.notes, v];
      keep();
      redo();
    };
    nb.onclick = e => {
      const b = e.target.closest('[data-rm]');
      if (!b) return;
      S.set[b.dataset.rm] = S.set[b.dataset.rm].filter((_, i) => i !== +b.dataset.i);
      keep();
      redo();
    };
    const cp = h('button', 'btn', `${ic('copy')}Copy brief for Claude`);
    cp.type = 'button';
    cp.style.alignSelf = 'flex-start';
    cp.style.zIndex = 1;
    cp.onclick = async () => {
      try {
        await navigator.clipboard.writeText(brief(D));
        cp.innerHTML = 'Copied. Paste it into any chat';
      } catch (e) {
        const t = h('textarea');
        t.value = brief(D);
        t.rows = 8;
        t.style.width = '100%';
        t.setAttribute('aria-label', 'Brief for Claude');
        cp.replaceWith(t);
        t.select();
      }
    };
    cs.push(
      stack(
        1,
        card({ title: 'Goals and notes', body: nb }),
        card({
          title: 'Coaching from Claude',
          body: [
            '<p class="sub">Copies your recent numbers, goals, races and notes as plain text. Paste it into a chat and ask for a plan.</p>',
            cp,
          ],
        }),
      ),
    );
    const ng = gi.length + (big != null ? 1 : 0);
    return {
      say:
        ng + ri.length + ni.length
          ? ['What your coach should know.', `${plural(ng, 'goal')}, ${plural(ri.length, 'race')}, ${plural(ni.length, 'note')}.`]
          : ['Tell your coach what matters.', 'Start with one goal.'],
      facts: [`${matchMedia('(hover:hover)').matches ? 'Hover over' : 'Tap'} a dot to see what it is`, 'Drag to turn it'],
      cs,
    };
  },

  /* ---------------------------------------------------------------- Wearables */
  sources(D) {
    const d = D.d,
      all = d.sources.filter(s => s.n > 1),
      dev = all.filter(s => s.kind !== 'app'),
      apps = all.filter(s => s.kind === 'app'),
      t = nowDay(),
      cs = [],
      left = D.ses.filter(s => s.left).length,
      ago = s => {
        const n = t - dn(s.last);
        return n < 1 ? 'today' : n === 1 ? 'yesterday' : n < 60 ? `${n} days ago` : dFull(dn(s.last));
      };
    const dc = dev.slice(0, 4).map(s => {
      const span = dn(s.last) - dn(s.first) + 1,
        live = t - dn(s.last) < 4;
      return card({
        span: 2,
        title: s.name,
        tag: live ? 'Up to date' : 'Quiet',
        tone: live ? 'good' : 'warn',
        big: num(s.days, 'int', 'days of data'),
        sub: `${dFull(dn(s.first))} to ${dFull(dn(s.last))}`,
        body: `<div style="display:flex;gap:14px;align-items:center"><svg class="ic" style="width:44px;height:44px;stroke-width:1.2" viewBox="0 0 24 24" aria-hidden="true">${IC[s.kind]}</svg><div style="flex:1;--k:76px">${row('Coverage', s.days / span, int((s.days / span) * 100) + '%', `Coverage|${int(s.days)} of ${int(span)}::days with a reading`)}<p class="sub">Last reading ${ago(s)}</p></div></div>`,
        src: s.model ? `Model ${s.model}, ${int(s.n)} readings used` : `${int(s.n)} readings used`,
      });
    });
    cs.push(stack(2, ...dc));
    if (apps.length)
      cs.push(
        card({
          span: 2,
          title: 'Apps that write to Apple Health',
          tag: plural(apps.length, 'app'),
          body: `<div>${apps
            .slice(0, 7)
            .map(
              s =>
                `<div class="ses"><span class="av">${ic('app')}</span><span class="n">${esc(s.name)}</span><span class="r">${plural(s.days, 'day')}</span><span class="d">last ${ago(s)}</span><span class="r d">${int(s.n)} readings</span></div>`,
            )
            .join('')}</div>`,
          src: 'Apple Health',
          table: () => [['App', 'Days', 'Readings', 'Last'], apps.map(s => [s.name, s.days, s.n, s.last])],
        }),
      );
    const b = h(
      'div',
      'do',
      `<button type="button" class="btn">${ic('update')}Load a newer export</button><button type="button" class="btn q">Setup</button>`,
    );
    b.style.zIndex = 1;
    b.children[0].onclick = askFile;
    b.children[1].onclick = () => openSetup('data');
    cs.push(
      card({
        span: 2,
        title: 'This snapshot',
        tag: S.sample ? 'Sample' : S.set.sync ? 'On all your devices' : 'This device only',
        body: [
          tiles([
            [
              d.live ? 'Last arrived' : 'Exported',
              S.sample
                ? 'made up'
                : dDay(dn(d.end)) + ', ' + new Date(d.pulled).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            ],
            ['Days', int(D.n)],
            ['Records read', int(d.counts.records)],
            ['Workouts', int(D.ses.filter(s => !s.sv).length)],
            ['Doubles removed', int(d.counts.doubles)],
            ['Left running', left ? int(left) : null],
          ]),
          b,
        ],
        src: d.live ? 'Your iPhone sends new numbers by itself' : 'Export again on your iPhone whenever you want fresh numbers',
      }),
    );
    cs.push(
      card({
        span: 2,
        title: 'What an Apple Watch doesn’t record',
        body:
          '<ul style="display:grid;gap:8px;padding-left:18px;list-style:disc" class="sub"><li>Sets, reps and weights. A strength log app is needed for a muscle map or one-rep max.</li><li>A readiness, stress or body battery score. Readiness here is this page’s own sum.</li><li>Food, unless another app writes it to Apple Health.</li>' +
          (left
            ? `<li>When you finished, if a recording is left on. ${left === 1 ? 'One session was' : left + ' sessions were'} left running for hours, so only the minutes with a raised heart rate are counted.</li>`
            : '') +
          '</ul>',
        src: 'Insight only, not medical advice. A card without data is left out',
      }),
    );
    const w = dev[0];
    return {
      say: [
        `${plural(dev.length, 'device')}, ${plural(D.n, 'day')} of history.`,
        w ? `${w.kind === 'watch' ? 'Your watch' : w.name} last reported ${ago(w)}.` : '',
      ],
      facts: [`${int(d.counts.records)} records read`, `${int(d.counts.heart)} heart rate readings`],
      cs,
    };
  },
};

/* ===== small shared cards ===== */
function weightCard(D) {
  const c = vital(D, 'weight', 'Weight', {
    key: 'one',
    unit: eff().kg,
    conv: v => (eff().kg === 'lb' ? v * 2.20462 : v),
    f: v => one(eff().kg === 'lb' ? v * 2.20462 : v),
    days: 180,
    gap: 60,
    fresh: 120,
    band: false,
    min: 3,
    src: 'Apple Health',
  });
  return c;
}
function drift(s, c) {
  if (!c.hr || s.min < 20 || !/run|bike|walk/.test(s.g)) return null;
  const a = Math.ceil(300 / c.step),
    n = c.hr.length,
    mid = Math.floor((a + n) / 2),
    part = (x, y) => {
      const h = [],
        v = [];
      for (let i = x; i < y; i++) {
        if (c.hr[i]) h.push(c.hr[i]);
        if (c.v && c.v[i] > 45) v.push(c.v[i]);
      }
      return { hr: avg(h), v: avg(v) };
    },
    p = part(a, mid),
    q = part(mid, n);
  if (!p.hr || !q.hr) return null;
  const pct = p.v && q.v ? (p.v / p.hr / (q.v / q.hr) - 1) * 100 : (q.hr / p.hr - 1) * 100,
    sp = v => (v ? (s.g === 'bike' ? one(v * 0.036 * U().k) + ' ' + U().n + '/h' : mmss((U().m * 100) / v) + ' /' + U().n) : '');
  return {
    pct,
    a: { hr: int(p.hr), v: sp(p.v) },
    b: { hr: int(q.hr), v: sp(q.v) },
    top: Math.max(p.hr, q.hr) * 1.05,
    say:
      pct < -1
        ? 'Less effort for the same speed in the second half'
        : pct < 5
          ? 'Under 5%: this effort sat within your endurance'
          : pct < 10
            ? '5 to 10%: heat, hills or pace were starting to cost'
            : 'Over 10%: a slower start or cooler hour would help',
  };
}
const IDEAS = ['Training done', 'Protein target', '10,000 steps', 'Mobility 10 min', 'Lights out by 23:00', 'No alcohol'];
function checkCard(E, t) {
  const day = isoOf(t),
    mk = day.slice(0, 7),
    dd = day.slice(8),
    done = new Set(S.sample ? E.checks.slice(0, 2) : S.ticks[mk]?.[dd] || []),
    box = h('div');
  if (!E.checks.length) {
    box.innerHTML = `<p class="sub" style="margin-bottom:12px">Tap the ones that matter to you.</p><div class="chips">${IDEAS.map(x => `<button type="button" class="chip">${x}</button>`).join('')}</div>`;
    box.onclick = e => {
      const b = e.target.closest('.chip');
      if (b) {
        S.set.checks = [...S.set.checks, b.textContent];
        keep();
        redo();
      }
    };
    return card({ title: 'Daily checklist', body: box, src: 'Add your own in Setup' });
  }
  box.innerHTML = E.checks
    .map((x, i) => `<label class="tick"><input type="checkbox" id="ck${i}" ${done.has(x) ? 'checked' : ''}><span>${esc(x)}</span></label>`)
    .join('');
  const c = card({
    title: 'Daily checklist',
    tag: `${E.checks.filter(x => done.has(x)).length} of ${E.checks.length}`,
    body: box,
    src: S.sample ? 'Sample list' : `${dDay(t)}, starts fresh each day`,
  });
  box.onchange = e => {
    const x = E.checks[+e.target.id.slice(2)];
    e.target.checked ? done.add(x) : done.delete(x);
    $('.pill', c).textContent = `${E.checks.filter(x => done.has(x)).length} of ${E.checks.length}`;
    if (S.sample) return;
    const m = (S.ticks[mk] = { ...(S.ticks[mk] || {}), [dd]: [...done] });
    disk.set('ticks', S.ticks);
    cloud.save('ticks-' + mk, m);
  };
  return c;
}
function setupCard() {
  const s = S.set,
    todo = [
      ['goals', 'Your 2027 goals', s.goals.length || s.big],
      ['races', 'Races and dates', s.races.length],
      ['week', 'A weekly plan', Object.values(s.week).some(Boolean)],
      ['look', 'The look you want', s.at > 0],
    ],
    b = h(
      'div',
      '',
      todo
        .map(
          ([k, n, ok]) =>
            `<button type="button" class="ses" data-k="${k}" style="grid-template-columns:minmax(0,1fr) auto"><span class="n">${n}</span><span class="r d">${ok ? 'Done' : 'Add'}</span></button>`,
        )
        .join('') + '<button type="button" class="btn q s" data-k="skip" style="margin-top:10px">Hide this</button>',
    );
  b.onclick = e => {
    const k = e.target.closest('[data-k]')?.dataset.k;
    if (k === 'skip') {
      S.set.skip = true;
      keep();
      redo();
    } else if (k) openSetup(k);
  };
  return card({ title: 'Make it yours', tag: `${todo.filter(x => x[2]).length} of ${todo.length}`, body: b });
}
function raceForm() {
  const f = h(
    'form',
    'add',
    '<label class="fld">Race<input id="rname" required maxlength="60" autocomplete="off"></label><div class="two"><label class="fld">Date<input id="rdate" type="date" required></label><label class="fld">Sport<select id="rsport"><option value="run">Run</option><option value="bike">Ride</option><option value="swim">Swim</option><option value="tennis">Tennis</option><option value="other">Other</option></select></label></div><div class="two"><label class="fld"><span>Distance, ' +
      U().n +
      '</span><input id="rkm" inputmode="decimal" autocomplete="off"></label><label class="fld">Goal, h:mm:ss<input id="rgoal" autocomplete="off"></label></div><button class="btn" style="justify-self:start">Add race</button>',
  );
  f.style.zIndex = 1;
  f.style.position = 'relative';
  f.onsubmit = e => {
    e.preventDefault();
    const v = k => $('#r' + k, f).value.trim(),
      km = parseFloat(v('km').replace(',', '.'));
    S.set.races = [
      ...S.set.races,
      {
        id: 'r' + Date.now().toString(36),
        name: v('name'),
        date: v('date'),
        sport: v('sport'),
        km: km > 0 ? Math.round((km / U().k) * 1000) / 1000 : 0,
        goal: v('goal'),
      },
    ];
    keep();
    redo();
  };
  return f;
}
