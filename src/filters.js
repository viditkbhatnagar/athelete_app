/* ===== filters =====
   Tennis, Health and Workouts each remember their own choice on this device, and everything on the screen follows it. */
const START = { tennis: { span: 'all' }, health: { span: 'now' }, workouts: { span: 'now' } };
const viewOf = tab => ({ ...START[tab], ...S.view[tab] });
const SPANS = [
  ['now', 'Latest'],
  ['all', 'All time'],
  ['12', '12 months'],
  ['3', '3 months'],
];
const PICKS = {
  day: [
    'Day of the week',
    ['', 'Any day'],
    ['week', 'Weekdays', k => k < 5],
    ['end', 'Weekends', k => k > 4],
    ...['Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays', 'Sundays'].map((n, i) => ['d' + i, n, k => k === i]),
  ],
  long: [
    'Length',
    ['', 'Any length'],
    ['60', 'Under 1 hour', m => m < 60],
    ['90', '1 to 1½ hours', m => m >= 60 && m < 90],
    ['120', '1½ to 2 hours', m => m >= 90 && m < 120],
    ['999', 'Over 2 hours', m => m >= 120],
  ],
};
const picked = (key, value) => PICKS[key].find(o => o[0] === value)?.[2];
/* keeps the sessions that match the day, length and sport chosen */
function matching(D, list, v) {
  const day = picked('day', v.day),
    long = picked('long', v.long);
  return list.filter(s => (!day || day(dowM(D.s0 + s.i))) && (!long || long(s.min)) && (!v.sport || s.g === v.sport));
}
/* the days a choice stands for, from the first day there is something to show */
function spanOf(D, k, from = 0) {
  if (/^\d{4}$/.test(k)) {
    const a = dn(k + '-01-01') - D.s0;
    return { k, a: Math.max(from, a), b: Math.min(D.L, dn(k + '-12-31') - D.s0), said: 'in ' + k };
  }
  if (k === 'all') return { k, a: from, b: D.L, said: 'since ' + ut(D.s0 + from).getUTCFullYear() };
  return { k, a: Math.max(from, D.L - (k === '3' ? 90 : 364)), b: D.L, said: `in the last ${k} months` };
}
/* the stretch to compare it with: the year before, up to the same date, or the same number of days before */
function spanBefore(D, span, from = 0) {
  if (span.k === 'all') return null;
  const year = /^\d{4}$/.test(span.k),
    a = year ? dn(+span.k - 1 + '-01-01') - D.s0 : span.a - (span.b - span.a + 1),
    b = year ? (span.b === D.L ? D.L - 365 : dn(+span.k - 1 + '-12-31') - D.s0) : span.a - 1;
  return a < from ? null : { a, b, name: year ? String(+span.k - 1) : `the ${span.k} months before` };
}
const within = (list, span) => list.filter(s => s.i >= span.a && s.i <= span.b);

/* one row of choices above the cards */
function filterBar(tab, years, picks = []) {
  const v = viewOf(tab),
    spans = [...SPANS.filter(x => x[0] !== 'now' || START[tab].span === 'now'), ...years.map(y => [String(y), String(y)])],
    changed = Object.keys(v).some(k => (v[k] || '') !== (START[tab][k] || '')),
    el = h('div', 'filters');
  el.setAttribute('role', 'group');
  el.setAttribute('aria-label', 'Filters');
  el.innerHTML =
    `<div class="spans" role="group" aria-label="Period">${spans.map(([k, n]) => `<button type="button" class="btn s${v.span === k ? '' : ' q'}" data-view="span" data-is="${k}" aria-pressed="${v.span === k}">${n}</button>`).join('')}</div>` +
    picks
      .map(([key, name, options]) => {
        const all = options || PICKS[key].slice(1);
        return `<select class="btn s q${v[key] ? ' set' : ''}" data-view="${key}" aria-label="${name || PICKS[key][0]}">${all.map(([k, n]) => `<option value="${k}"${(v[key] || '') === k ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select>`;
      })
      .join('') +
    (changed ? '<button type="button" class="btn s q" data-view="clear">Clear</button>' : '');
  return el;
}
function setView(change) {
  S.view = { ...S.view, [S.tab]: change ? { ...S.view[S.tab], ...change } : {} };
  disk.set('view', S.view);
  render(false);
}
/* years with something in them, newest first */
const yearsOf = list => [...new Set(list.map(s => +s.d.slice(0, 4)))].sort((a, b) => b - a);
const choose = e => {
  const b = e.target.closest('[data-view]');
  if (!b || (e.type === 'click') === (b.tagName === 'SELECT')) return;
  const key = b.dataset.view,
    is = b.dataset.is ?? b.value;
  setView(key === 'clear' ? null : { [key]: is });
  const again = $(`[data-view="${key}"]${b.dataset.is ? `[data-is="${is}"]` : ''}`, main) || $('.filters [aria-pressed=true]', main);
  again?.focus({ preventScroll: true });
};
document.addEventListener('click', choose);
document.addEventListener('change', choose);

/* ===== cards that follow a stretch of days ===== */
/* weeks when it is short, months when it isn't */
function buckets(D, a, b) {
  const out = [];
  if (b - a < 120) {
    for (let w = a - dowM(D.s0 + a); w <= b; w += 7)
      out.push({ a: w, b: w + 6, name: 'Week of ' + dDay(D.s0 + w), short: dShort(D.s0 + w) });
    return out;
  }
  const d = ut(D.s0 + a);
  for (let k = 0; ; k++) {
    const first = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + k, 1)),
      y = first.getUTCFullYear(),
      m = first.getUTCMonth(),
      from = first / DAYMS - D.s0;
    if (from > b) return out;
    out.push({ a: from, b: Date.UTC(y, m + 1, 0) / DAYMS - D.s0, name: `${MON[m]} ${y}`, m, y });
  }
}
function bucketTicks(B, W) {
  if (B[0].m == null) {
    const each = Math.ceil(B.length / Math.max(2, Math.floor(W / 74)));
    return B.map((x, i) => [i, x.short]).filter((x, i) => (B.length - 1 - i) % each === 0);
  }
  const each = B.length <= 13 ? (W < 420 ? 3 : 1) : B.length <= 30 ? (W < 420 ? 6 : 3) : 12;
  return B.map((x, i) => [i, x.m || B.length <= 13 ? MON[x.m] : String(x.y)]).filter((x, i) => B[i].m % each === 0);
}
const time = list => sum(list.map(s => s.min));
/* a total with days from the tennis history in it is no exact count, so it is rounded */
const roughly = (list, v, to) => (list.some(s => s.est) ? Math.round(v / to) * to : v);
const totalHours = list => roughly(list, time(list) / 60, 10);
function timeCard(D, list, span, o) {
  const B = buckets(D, span.a, span.b).map(x => {
      const l = within(list, x);
      return { ...x, t: time(l), n: l.length, shots: sum(l.map(s => s.shots || 0)) };
    }),
    before = spanBefore(D, span, o.from),
    was = before ? time(within(o.all, before)) : 0,
    now = span.b === D.L ? B.length - 1 : -1;
  return card({
    span: 2,
    title: o.title,
    m: o.m,
    big: num(totalHours(list), 'int', 'hours'),
    sub: `${plural(list.length, 'session')}, ${hm(time(list) / list.length)} each on average`,
    tag:
      was > 60
        ? time(list) > was * 3
          ? `${one(time(list) / was)}× ${before.name}`
          : `${signed(((time(list) - was) / was) * 100)}% on ${before.name}`
        : '',
    src: o.src,
    body: bars({
      h: 150,
      label: `Hours ${span.said}, by ${B[0].m == null ? 'week' : 'month'}`,
      v: B.map(x => x.t),
      hi: now,
      steps: [60, 120, 300, 600, 1200, 1800],
      yf: v => v / 60 + ' h',
      fmt: hm,
      name: o.name,
      more: i => [['', B[i].n === 1 ? 'session' : 'sessions', String(B[i].n)], ...(B[i].shots ? [['', 'shots', int(B[i].shots)]] : [])],
      x: i => B[i].name,
      xt: W => bucketTicks(B, W),
    }),
    table: () => [
      [B[0].m == null ? 'Week' : 'Month', 'Time', 'Sessions', ...(o.shots ? ['Shots'] : [])],
      B.slice()
        .reverse()
        .map(x => [x.name, hm(x.t), x.n, ...(o.shots ? [x.shots ? int(x.shots) : '–'] : [])]),
    ],
  });
}

/* every session that matches, in one table: tap a heading to sort by it */
const FIELDS = {
  day: ['Day', (s, D) => dFull(D.s0 + s.i), s => s.i + s.at / 1440],
  name: ['Session', s => s.nm, null],
  at: ['Start', s => clock(s.at), s => s.at],
  min: ['Time', s => hm(s.min), s => s.min],
  shots: ['Shots', s => (s.shots ? int(s.shots) : '–'), s => s.shots],
  rate: ['Shots an hour', s => perHour(s) ?? '–', perHour],
  km: ['Distance', s => (s.km ? dist(s.km) : '–'), s => s.km],
  hr: ['Heart rate', s => s.hr || '–', s => s.hr],
  kcal: ['Energy', s => (s.kcal ? int(s.kcal) + ' kcal' : '–'), s => s.kcal],
  load: ['Load', s => int(s.load), s => s.load],
};
function everySession(D, list, fields, src) {
  const by = S.sort && fields.includes(S.sort.k) ? S.sort : { k: 'day', up: false },
    value = FIELDS[by.k][2],
    sorted = list.slice().sort((a, b) => ((value(a) ?? -1) - (value(b) ?? -1)) * (by.up ? 1 : -1)),
    box = h('div', 'tbl every'),
    more = h('div', 'do'),
    cell = (s, k) => {
      const text = esc(FIELDS[k][1](s, D));
      if (k !== 'day') return `<td>${text}</td>`;
      return `<td>${canPlay(s) ? playButton(D, s).outerHTML : ''}${D.d.curve[s.id] ? `<button type="button" data-open="${esc(s.id)}">${text}</button>` : text}</td>`;
    };
  let shown = 0;
  box.innerHTML = `<table><thead><tr>${fields
    .map(k =>
      FIELDS[k][2]
        ? `<th aria-sort="${by.k !== k ? 'none' : by.up ? 'ascending' : 'descending'}"><button type="button" data-sort="${k}">${FIELDS[k][0]}</button></th>`
        : `<th>${FIELDS[k][0]}</th>`,
    )
    .join('')}</tr></thead><tbody></tbody></table>`;
  const show = n => {
    $('tbody', box).insertAdjacentHTML(
      'beforeend',
      sorted
        .slice(shown, n)
        .map(s => `<tr>${fields.map(k => cell(s, k)).join('')}</tr>`)
        .join(''),
    );
    shown = Math.min(n, sorted.length);
    const left = sorted.length - shown;
    more.innerHTML =
      (left > 100 ? '<button type="button" class="btn q s" data-more="100">Show 100 more</button>' : '') +
      (left ? `<button type="button" class="btn q s" data-more="all">Show all ${int(sorted.length)}</button>` : '') +
      '<button type="button" class="btn q s" data-more="file">Download these</button>';
  };
  show(15);
  more.style.zIndex = box.style.zIndex = 1;
  const c = card({ span: 4, title: 'Every session', tag: plural(list.length, 'session'), body: [box, more], src });
  c.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.open) {
      S.sess = b.dataset.open;
      go('session');
    } else if (b.dataset.sort) {
      S.sort = { k: b.dataset.sort, up: by.k === b.dataset.sort && !by.up };
      const next = everySession(D, list, fields, src);
      next.style.gridColumn = c.style.gridColumn;
      c.replaceWith(next);
      $(`[data-sort="${S.sort.k}"]`, next).focus({ preventScroll: true });
    } else if (b.dataset.more === 'file') saveTable(b, sorted);
    else if (b.dataset.more) show(b.dataset.more === 'all' ? sorted.length : shown + 100);
  });
  return c;
}
