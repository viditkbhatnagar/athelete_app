/* ===== the hover readout, shared by every chart ===== */
const tip = $('#tip');
function showTip(t, x, y) {
  tip.textContent = '';
  const p = h('p');
  p.textContent = t.title;
  tip.append(p);
  for (const [c, name, val] of t.rows || []) {
    const d = h('div');
    if (c) {
      const i = h('i');
      i.style.background = c;
      d.append(i);
    }
    const b = h('b');
    b.textContent = val;
    d.append(b);
    if (name) {
      const s = h('span');
      s.textContent = name;
      d.append(s);
    }
    tip.append(d);
  }
  tip.classList.add('on');
  const r = tip.getBoundingClientRect(),
    W = innerWidth,
    H = innerHeight;
  tip.style.left = clamp(x + 16 + r.width > W ? x - r.width - 14 : x + 16, 6, W - r.width - 6) + 'px';
  tip.style.top = clamp(y - r.height - 12 < 4 ? y + 18 : y - r.height - 12, 4, H - r.height - 4) + 'px';
}
const hideTip = () => tip.classList.remove('on');
const parseTip = s => {
  const [title, ...r] = s.split('|');
  return {
    title,
    rows: r.map(x => {
      const [v, n] = x.split('::');
      return ['', n || '', v];
    }),
  };
}; // data-t="Title|value::name|…"
for (const ev of ['pointerover', 'focusin'])
  document.addEventListener(ev, e => {
    const el = e.target.closest?.('[data-t]');
    if (!el) return;
    const r = el.getBoundingClientRect();
    showTip(parseTip(el.dataset.t), ev === 'focusin' ? r.left + r.width / 2 : e.clientX, ev === 'focusin' ? r.top : e.clientY);
  });
document.addEventListener('pointermove', e => {
  const el = e.target.closest?.('[data-t]');
  if (el) showTip(parseTip(el.dataset.t), e.clientX, e.clientY);
});
for (const ev of ['pointerout', 'focusout'])
  document.addEventListener(ev, e => {
    if (e.target.closest?.('[data-t]')) hideTip();
  });

/* ===== a chart is a box that redraws itself at its own size =====
   paint(W,H) returns {svg, n, near(x,y) -> index, at(i) -> {x, dots:[[x,y,colour]], title, rows, on}} */
const RO = new ResizeObserver(es => {
  for (const e of es) {
    const el = e.target,
      w = Math.round(el.clientWidth),
      g = Math.round(el.clientHeight);
    if (w > 20 && g > 20 && (Math.abs(w - (el._w || 0)) > 1 || Math.abs(g - (el._h || 0)) > 1)) el._draw(!el._w);
  }
});
function plot(min, label, paint) {
  const el = h('div', 'plot');
  el.style.minHeight = min + 'px';
  el.tabIndex = 0;
  el.setAttribute('role', 'img');
  el.setAttribute('aria-label', label + '. Use the arrow keys to read values.');
  el._draw = first => {
    el._w = Math.round(el.clientWidth);
    el._h = Math.round(el.clientHeight);
    el._p = paint(el._w, el._h);
    el.classList.toggle('still', !first);
    el.innerHTML = `<svg viewBox="0 0 ${el._w} ${el._h}" aria-hidden="true">${el._p.svg}<g class="ov"></g></svg>`;
  };
  const point = (i, cx, cy) => {
      const p = el._p;
      if (!p?.at || i == null || i < 0 || i >= p.n) return off();
      const t = p.at(i);
      if (!t) return off();
      el._k = i;
      $('.ov', el).innerHTML =
        (t.x != null ? `<line class="cx" x1="${t.x}" x2="${t.x}" y1="4" y2="${p.base ?? el._h - 20}"/>` : '') +
        (t.dots || []).map(d => `<circle class="cd" cx="${d[0]}" cy="${d[1]}" r="4.500" style="fill:${d[2]}"/>`).join('');
      $$('.on', el).forEach(x => x.classList.remove('on'));
      if (t.on) $$(t.on, el).forEach(x => x.classList.add('on'));
      const r = el.getBoundingClientRect();
      showTip(t, cx ?? r.left + ((t.x ?? el._w / 2) / el._w) * r.width, cy ?? r.top + 16);
    },
    off = () => {
      const o = $('.ov', el);
      if (o) o.innerHTML = '';
      $$('.on', el).forEach(x => x.classList.remove('on'));
      hideTip();
    };
  const mv = e => {
    const p = el._p;
    if (!p?.near) return;
    const r = el.getBoundingClientRect();
    point(p.near(((e.clientX - r.left) / r.width) * el._w, ((e.clientY - r.top) / r.height) * el._h), e.clientX, e.clientY);
  };
  el.addEventListener('pointermove', mv);
  el.addEventListener('pointerdown', mv);
  el.addEventListener('pointerleave', off);
  el.addEventListener('blur', off);
  el.addEventListener('keydown', e => {
    const p = el._p;
    if (!p?.n || !/^Arrow(Left|Right)$/.test(e.key)) return;
    e.preventDefault();
    const by = e.key === 'ArrowLeft' ? -1 : 1,
      from = el._k ?? (by < 0 ? p.n : -1);
    point(clamp(p.next ? p.next(from, by) : from + by, 0, p.n - 1));
  });
  RO.observe(el);
  return el;
}
function ticks(lo, hi, want = 3, steps) {
  const span = hi - lo || 1,
    mag = 10 ** Math.floor(Math.log10(span / want)),
    at = st => {
      const out = [];
      for (let v = Math.ceil(lo / st - 1e-9) * st; v <= hi + st * 1e-6; v += st) out.push(Math.round(v * 1e6) / 1e6 || 0);
      return out;
    };
  const all = (steps || [0.2, 0.25, 0.5, 1, 2, 2.5, 5, 10].map(m => m * mag)).map(at),
    fit = all.filter(a => a.length <= want + 1 && a.length > 1);
  return fit[0] || all.filter(a => a.length <= want + 1)[0] || all.at(-1);
}
/* date labels under a daily chart that starts on day number a */
function dateTicks(a, n, W) {
  const max = Math.max(2, Math.floor(W / 74)),
    out = [];
  if (n > 500) {
    // more than a year and a half: name the years, with midsummer between them when there is room
    for (let i = 0; i < n; i++) {
      const d = ut(a + i),
        m = d.getUTCMonth();
      if (d.getUTCDate() === 1 && (m === 0 || (m === 6 && n / 182 < max))) out.push([i, m ? 'Jul' : String(d.getUTCFullYear())]);
    }
    return out.filter(x => x[0] > n * 0.02 && x[0] < n * 0.98);
  }
  if (n > 75) {
    let m = [],
      prev = -1;
    for (let i = 0; i < n; i++) {
      const d = ut(a + i);
      if (d.getUTCDate() === 1) m.push([i, MON[d.getUTCMonth()]]);
    }
    const k = Math.ceil(m.length / max);
    m = m.filter((x, i) => (m.length - 1 - i) % k === 0);
    return m.filter(x => x[0] > n * 0.02 && x[0] < n * 0.98);
  }
  const st = Math.max(1, Math.ceil(n / max)),
    k = n > 16 ? Math.ceil(st / 7) * 7 : st;
  for (let i = n - 1; i >= 0; i -= k) out.unshift([i, dShort(a + i)]);
  return out;
}
const xText = (T, X, W, H, l, r) =>
  T.map(([i, t]) => {
    const x = X(i),
      w = t.length * 3.3;
    return `<text x="${clamp(x, l + w, W - r - w).toFixed(1)}" y="${H - 5}" text-anchor="middle">${esc(t)}</text>`;
  }).join('');

/* line chart: s:[{n,v,cls,c,fill}], band:{lo,hi,n}, ref:{v,n}, x:titles, xt(W):ticks, snap: point at the nearest day that has a value */
function lines(o) {
  const n = o.s[0].v.length;
  return plot(o.h || 150, o.label, (W, H) => {
    const l = o.left ?? 34,
      r = 12,
      tp = 12,
      b = 24,
      iw = W - l - r,
      ih = H - tp - b,
      all = [];
    o.s.forEach(s => s.v.forEach(v => v != null && all.push(v)));
    if (o.band) for (const k of ['lo', 'hi']) o.band[k].forEach(v => v != null && all.push(v));
    if (o.ref) all.push(o.ref.v);
    let lo = Math.min(...all),
      hi = Math.max(...all);
    const ms = o.min || 1;
    if (hi - lo < ms) {
      const m = (hi + lo) / 2;
      lo = m - ms / 2;
      hi = m + ms / 2;
    }
    const pd = (hi - lo) * 0.07;
    lo = o.zero ? 0 : lo - pd;
    hi += pd;
    const T = ticks(lo, hi, H < 150 ? 2 : 3, o.steps),
      X = i => l + (n < 2 ? iw / 2 : (i / (n - 1)) * iw),
      Y = v => tp + ((o.inv ? v - lo : hi - v) / (hi - lo)) * ih,
      f = o.yf || int;
    let g =
      T.map(
        t =>
          `<line class="g" x1="${l}" x2="${W - r}" y1="${Y(t).toFixed(1)}" y2="${Y(t).toFixed(1)}"/><text x="${l - 7}" y="${(Y(t) + 4).toFixed(1)}" text-anchor="end">${esc(f(t))}</text>`,
      ).join('') + xText(o.xt ? o.xt(iw) : [], X, W, H, l - 10, 0);
    if (o.band) {
      const u = [],
        d = [];
      o.band.hi.forEach((v, i) => {
        if (v != null) {
          u.push(`${X(i).toFixed(1)},${Y(v).toFixed(1)}`);
          d.unshift(`${X(i).toFixed(1)},${Y(o.band.lo[i]).toFixed(1)}`);
        }
      });
      if (u.length > 1) g += `<path class="bd" d="M${u.join('L')}L${d.join('L')}Z"/>`;
    }
    if (o.ref)
      g += `<line class="rf" x1="${l}" x2="${W - r}" y1="${Y(o.ref.v)}" y2="${Y(o.ref.v)}"/><text class="rl" x="${W - r}" y="${Y(o.ref.v) - 6}" text-anchor="end">${esc(o.ref.n)}</text>`;
    for (const s of o.s) {
      let p = '',
        seen = -1e9,
        last = null,
        first = null;
      const gap = o.gap || 6;
      s.v.forEach((v, i) => {
        if (v == null) return;
        p += (i - seen > gap ? 'M' : 'L') + X(i).toFixed(1) + ',' + Y(v).toFixed(1);
        seen = i;
        last = [i, v];
        if (!first) first = i;
      });
      if (!last) continue;
      if (s.dots)
        g += s.v
          .map((v, i) =>
            v == null
              ? ''
              : `<circle cx="${X(i).toFixed(1)}" cy="${Y(v).toFixed(1)}" r="${s.dots === 'e' ? 1.4 : 2.2}" fill="var(--c)" opacity="${s.dots === 'e' ? 0.2 : 0.5}"/>`,
          )
          .join('');
      else {
        if (s.fill)
          g += `<path class="ar" d="${p.replace(/M/g, (m, i) => (i ? 'L' : 'M'))}L${X(last[0]).toFixed(1)},${H - b}L${X(first || 0).toFixed(1)},${H - b}Z"/>`;
        g += `<path class="ln ${s.cls || ''}" pathLength="1" d="${p}"/><circle class="end ${s.cls || ''}" cx="${X(last[0]).toFixed(1)}" cy="${Y(last[1]).toFixed(1)}" r="4.500"/>`;
      }
    }
    return {
      svg: g,
      n,
      base: H - b,
      near: x => {
        const i = Math.round(((x - l) / iw) * (n - 1));
        if (o.snap) for (let k = 0; k < n / 10; k++) for (const j of [i - k, i + k]) if (o.s.some(s => s.dots && s.v[j] != null)) return j;
        return i;
      },
      next: o.snap
        ? (i, by) => {
            let j = i + by;
            while (j > 0 && j < n - 1 && !o.s.some(s => s.dots && s.v[j] != null)) j += by;
            return j;
          }
        : null,
      at: i => {
        const rows = [],
          dots = [];
        for (const s of o.s) {
          const v = s.v[i];
          if (v == null) continue;
          const c = s.cls === 'b' ? 'var(--hi)' : s.cls === 'm' ? 'var(--ink3)' : 'var(--c)';
          dots.push([X(i), Y(v), c]);
          rows.push([c, s.n, (o.fmt || f)(v)]);
        }
        if (o.band && o.band.lo[i] != null) rows.push(['', o.band.n, `${f(o.band.lo[i])} to ${f(o.band.hi[i])}`]);
        if (o.ref && rows.length) rows.push(['', 'reference', o.ref.n]);
        return rows.length ? { x: X(i), dots, title: o.x(i), rows } : { x: X(i), title: o.x(i), rows: [['', '', 'No reading']] };
      },
    };
  });
}
/* columns: v:[…] or stack:[{n,v,cls}], hi:index|fn, ref */
function bars(o) {
  const n = (o.v || o.stack[0].v).length,
    tot = i => (o.v ? o.v[i] || 0 : sum(o.stack.map(s => s.v[i] || 0)));
  return plot(o.h || 140, o.label, (W, H) => {
    const l = o.left ?? 34,
      r = 6,
      tp = 14,
      b = 24,
      iw = W - l - r,
      ih = H - tp - b,
      hi = Math.max(1, ...Array.from({ length: n }, (_, i) => tot(i)), o.ref ? o.ref.v * 1.08 : 0) * 1.04,
      T = l ? ticks(0, hi, H < 150 ? 2 : 3, o.steps) : [],
      slot = iw / n,
      bw = Math.max(2, Math.min(24, slot * 0.66)),
      X = i => l + slot * (i + 0.5),
      Y = v => tp + (1 - v / hi) * ih,
      f = o.yf || int,
      R = Math.min(+getComputedStyle(document.body).getPropertyValue('--br').replace('px', '') || 0, bw / 2),
      on = i => (typeof o.hi === 'function' ? o.hi(i) : o.hi === i);
    const col = (x, y, hgt, top, cls, i) => {
      const q = Math.min(R, hgt);
      return hgt < 0.5
        ? ''
        : top
          ? `<path class="br ${cls}" style="--i:${i}" data-i="${i}" d="M${x},${y + hgt}V${y + q}q0,${-q} ${q},${-q}h${bw - 2 * q}q${q},0 ${q},${q}V${y + hgt}Z"/>`
          : `<rect class="br ${cls}" style="--i:${i}" data-i="${i}" x="${x}" y="${y}" width="${bw}" height="${hgt}"/>`;
    };
    let g =
      T.map(
        t =>
          `<line class="g" x1="${l}" x2="${W - r}" y1="${Y(t).toFixed(1)}" y2="${Y(t).toFixed(1)}"/><text x="${l - 7}" y="${(Y(t) + 4).toFixed(1)}" text-anchor="end">${esc(f(t))}</text>`,
      ).join('') + xText(typeof o.xt === 'function' ? o.xt(iw) : o.xt || [], X, W, H, l ? l - 10 : 0, 0);
    for (let i = 0; i < n; i++) {
      const x = +(X(i) - bw / 2).toFixed(2);
      if (o.v) g += col(x, Y(o.v[i] || 0), H - b - Y(o.v[i] || 0), true, on(i) ? 'h' : '', i);
      else {
        let y0 = H - b;
        const top = o.stack.reduce((a, s, k) => (s.v[i] ? k : a), -1);
        o.stack.forEach((s, k) => {
          const v = s.v[i] || 0,
            hgt = (v / hi) * ih;
          if (hgt > 0.5) g += col(x, y0 - hgt, Math.max(0.6, hgt - (k < top ? 2 : 0)), k === top, s.cls, i);
          y0 -= hgt;
        });
      }
    }
    if (o.ref)
      g += `<line class="rf" x1="${l}" x2="${W - r}" y1="${Y(o.ref.v)}" y2="${Y(o.ref.v)}"/><text class="rl" x="${W - r}" y="${Y(o.ref.v) - 6}" text-anchor="end">${esc(o.ref.n)}</text>`;
    return {
      svg: g,
      n,
      near: x => Math.floor((x - l) / slot),
      at: i => ({
        x: null,
        on: `[data-i="${i}"]`,
        title: o.x(i),
        rows: o.v
          ? [['var(--c)', o.name || '', o.v[i] == null ? 'No reading' : (o.fmt || f)(o.v[i])], ...(o.more ? o.more(i) : [])]
          : [...o.stack.map(s => [`var(--c)`, s.n, (o.fmt || f)(s.v[i] || 0)]).reverse(), ['', 'in all', (o.fmt || f)(tot(i))]],
      }),
    };
  });
}
/* floating bars: from lo[i] to hi[i], such as bedtime to waking */
function spans(o) {
  const n = o.lo.length;
  return plot(o.h || 150, o.label, (W, H) => {
    const l = 44,
      r = 6,
      tp = 8,
      b = 24,
      iw = W - l - r,
      ih = H - tp - b,
      a = o.lo.filter(v => v != null),
      z = o.hi.filter(v => v != null),
      lo = Math.floor(Math.min(...a) / 60) * 60,
      hi = Math.ceil(Math.max(...z) / 60) * 60,
      slot = iw / n,
      bw = Math.min(16, slot * 0.6),
      X = i => l + slot * (i + 0.5),
      Y = v => tp + ((v - lo) / (hi - lo)) * ih;
    let g =
      ticks(lo, hi, 4, [60, 120, 180, 240, 360])
        .map(
          t =>
            `<line class="g" x1="${l}" x2="${W - r}" y1="${Y(t)}" y2="${Y(t)}"/><text x="${l - 7}" y="${Y(t) + 4}" text-anchor="end">${clock(t)}</text>`,
        )
        .join('') + xText(o.xt(iw), X, W, H, l - 10, 0);
    for (let i = 0; i < n; i++)
      if (o.lo[i] != null)
        g += `<rect class="br ${i === n - 1 ? 'h' : ''}" data-i="${i}" style="--i:${i}" x="${(X(i) - bw / 2).toFixed(1)}" y="${Y(o.lo[i]).toFixed(1)}" width="${bw}" height="${(Y(o.hi[i]) - Y(o.lo[i])).toFixed(1)}" rx="${Math.min(5, bw / 2)}"/>`;
    return {
      svg: g,
      n,
      near: x => Math.floor((x - l) / slot),
      at: i =>
        o.lo[i] == null
          ? { title: o.x(i), rows: [['', '', 'No reading']] }
          : {
              on: `[data-i="${i}"]`,
              title: o.x(i),
              rows: [
                ['', 'asleep', clock(o.lo[i])],
                ['', 'awake', clock(o.hi[i])],
              ],
            },
    };
  });
}
/* last night, stage by stage */
const STAGES = [
  [1, 'Awake', 's1'],
  [4, 'REM', 's4'],
  [2, 'Core', 's2'],
  [3, 'Deep', 's3'],
];
function hypno(seg) {
  const lane = { 1: 0, 4: 1, 2: 2, 5: 2, 3: 3 },
    a = seg[0][0],
    z = seg.at(-1)[0] + seg.at(-1)[1];
  return plot(150, 'Sleep stages through the night', (W, H) => {
    const l = 48,
      r = 8,
      b = 24,
      tp = 4,
      iw = W - l - r,
      lh = (H - b - tp) / 4,
      X = m => l + ((m - a) / (z - a)) * iw;
    let g = STAGES.map(
      ([, n], k) =>
        `<text x="0" y="${tp + lh * (k + 0.5) + 4}">${n}</text><line class="g" x1="${l}" x2="${W - r}" y1="${tp + lh * (k + 0.5)}" y2="${tp + lh * (k + 0.5)}"/>`,
    ).join('');
    seg.forEach(([s, d, k], i) => {
      const q = lane[k],
        x = X(s),
        w = Math.max(1.5, X(s + d) - x - 0.6),
        y = tp + lh * q + lh * 0.16;
      if (i) {
        const p = lane[seg[i - 1][2]];
        g += `<line x1="${x}" x2="${x}" y1="${tp + lh * (Math.min(p, q) + 0.5)}" y2="${tp + lh * (Math.max(p, q) + 0.5)}" stroke="var(--c)" stroke-width="1" opacity=".35"/>`;
      }
      g += `<rect class="br ${STAGES[q][2]}" data-i="${i}" style="--i:${Math.min(i, 26)}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${(lh * 0.68).toFixed(1)}" rx="${Math.min(5, w / 2)}"/>`;
    });
    const T = ticks(a, z, Math.max(2, W / 110), [60, 120, 180, 240]);
    g += T.map(t => `<text x="${X(t)}" y="${H - 5}" text-anchor="middle">${clock(t)}</text>`).join('');
    return {
      svg: g,
      n: seg.length,
      near: x => {
        const m = a + ((x - l) / iw) * (z - a);
        return seg.findIndex(s => m >= s[0] && m < s[0] + s[1]);
      },
      at: i => {
        const [s, d, k] = seg[i];
        return { on: `[data-i="${i}"]`, title: STAGES[lane[k]][1], rows: [['', `${clock(s)} to ${clock(s + d)}`, hm(d)]] };
      },
    };
  });
}
/* a run or ride as a line on the ground; there is no street map, and both ends are cut */
function cumulate(c) {
  let t = 0;
  return c._cum || (c._cum = c.v ? c.v.map(v => (t += (v / 100) * c.step)) : null);
}
function routeMap(c, s, min = 190) {
  const [x, y] = c.xy,
    n = x.length,
    cum = cumulate(c),
    full = (s.km || 0) * 1000,
    at = i => 500 + (i / (n - 1)) * (full - 1000);
  return plot(min, 'The shape of the route', (W, H) => {
    const p = 20,
      x0 = Math.min(...x),
      x1 = Math.max(...x),
      y0 = Math.min(...y),
      y1 = Math.max(...y),
      k = Math.min((W - 2 * p) / (x1 - x0 || 1), (H - 2 * p - 14) / (y1 - y0 || 1)),
      ox = (W - (x1 - x0) * k) / 2,
      oy = (H - 14 - (y1 - y0) * k) / 2,
      X = i => ox + (x[i] - x0) * k,
      Y = i => oy + (y1 - y[i]) * k,
      u = U();
    const bar = [100, 200, 500, 1000, 2000, 5000, 10000].filter(m => m * k < W * 0.3).at(-1) || 100,
      lab = bar >= 1000 ? bar / 1000 + ' km' : bar + ' m';
    let d = '';
    for (let i = 0; i < n; i++) d += (i ? 'L' : 'M') + X(i).toFixed(1) + ',' + Y(i).toFixed(1);
    return {
      svg: `<path class="rt-l" pathLength="1" d="${d}"/><circle class="end" cx="${X(0)}" cy="${Y(0)}" r="5"/><circle class="end b" cx="${X(n - 1)}" cy="${Y(n - 1)}" r="5"/><path d="M4 ${H - 10}v5h${bar * k}v-5" fill="none" stroke="var(--ink2)"/><text x="${bar * k + 11}" y="${H - 5}">${lab}</text>`,
      n,
      near: (a, b) => {
        let m = 1e9,
          q = 0;
        for (let i = 0; i < n; i++) {
          const e = (X(i) - a) ** 2 + (Y(i) - b) ** 2;
          if (e < m) {
            m = e;
            q = i;
          }
        }
        return q;
      },
      at: i => {
        const m = at(i),
          rows = [];
        if (cum) {
          const t = Math.max(
            0,
            cum.findIndex(v => v >= m),
          );
          if (c.hr?.[t]) rows.push(['', 'bpm', String(c.hr[t])]);
          if (c.v[t] > 40)
            rows.push([
              '',
              s.g === 'bike' ? 'speed' : 'pace',
              s.g === 'bike' ? one(c.v[t] * 0.036 * u.k) + ' ' + u.n + '/h' : mmss((u.m * 100) / c.v[t]) + ' /' + u.n,
            ]);
        }
        return { dots: [[X(i), Y(i), 'var(--hi)']], title: dist(m / 1000) + ' in', rows };
      },
    };
  });
}
/* heart rate, pace and height share one time axis and one crosshair, each on its own scale */
function curves3(c, s, D) {
  const u = U(),
    n = (c.hr || c.v).length,
    cum = cumulate(c),
    ride = s.g === 'bike',
    P = [];
  if (c.hr)
    P.push({
      n: 'Heart rate',
      c: 'heart',
      v: c.hr,
      f: v => int(v),
      unit: 'bpm',
      w: 1.35,
      ref: D.lim && D.lim[1] > Math.min(...c.hr.filter(Boolean)) - 12 ? { v: D.lim[1], n: `Aerobic cap ${D.lim[1]}` } : null,
    });
  if (c.v)
    P.push(
      ride
        ? { n: 'Speed', c: 'bike', v: c.v.map(v => (v > 30 ? v * 0.036 * u.k : null)), f: one, unit: u.n + '/h', w: 1 }
        : {
            n: 'Pace',
            c: s.g === 'walk' ? 'walk' : 'run',
            v: c.v.map(v => (v > 45 ? (u.m * 100) / v : null)),
            f: mmss,
            unit: '/' + u.n,
            inv: 1,
            w: 1,
            steps: [10, 15, 30, 60, 120, 300],
          },
    );
  if (c.el) P.push({ n: 'Elevation', c: 'other', v: c.el, f: v => int(v), unit: 'm', fill: 1, w: 0.75 });
  return plot(P.length * 118 + 30, 'Heart rate, pace and elevation over the session', (W, H) => {
    const l = 42,
      r = 10,
      b = 24,
      gap = 26,
      iw = W - l - r,
      W1 = sum(P.map(p => p.w)),
      ih = H - b - gap * P.length,
      X = i => l + (i / (n - 1)) * iw;
    let top = 0,
      g = '';
    const km = cum && cum.at(-1) / u.m,
      marksAt = [];
    if (km > 1.2) {
      const st = [1, 2, 5, 10, 20].find(q => (iw / km) * q > 46) || 50;
      for (let k = st; k < km; k += st) {
        const i = cum.findIndex(v => v >= k * u.m);
        if (i > 0) marksAt.push([i, k]);
      }
      g += marksAt
        .map(
          ([i, k], q) =>
            `<line class="g" x1="${X(i)}" x2="${X(i)}" y1="${gap - 4}" y2="${H - b}"/><text x="${X(i)}" y="${H - 5}" text-anchor="middle">${k}${q ? '' : ' ' + u.n}</text>`,
        )
        .join('');
    } else
      g += ticks(0, (n * c.step) / 60, Math.max(2, iw / 90), [5, 10, 15, 20, 30, 60, 120, 240])
        .filter(t => t > 0)
        .map(t => `<text x="${l + ((t * 60) / (n * c.step)) * iw}" y="${H - 5}" text-anchor="middle">${int(t)} min</text>`)
        .join('');
    const Ys = P.map(p => {
      const hgt = (ih * p.w) / W1,
        y0 = top + gap,
        s2 = p.v.filter(v => v != null).sort((a, b) => a - b),
        q = f => s2[Math.floor((s2.length - 1) * f)];
      let lo = q(p.inv ? 0.01 : 0.02),
        hi = q(p.inv ? 0.96 : 0.995);
      if (p.ref) hi = Math.max(hi, p.ref.v + 2);
      const ms = p.inv ? 40 : 12;
      if (hi - lo < ms) {
        const m = (hi + lo) / 2;
        lo = m - ms / 2;
        hi = m + ms / 2;
      }
      const pd = (hi - lo) * 0.06;
      lo -= pd;
      hi += pd;
      const Y = v => y0 + ((p.inv ? clamp(v, lo, hi) - lo : hi - clamp(v, lo, hi)) / (hi - lo)) * hgt;
      let d = '',
        seen = -9;
      p.v.forEach((v, i) => {
        if (v == null) return;
        d += (i - seen > 4 ? 'M' : 'L') + X(i).toFixed(1) + ',' + Y(v).toFixed(1);
        seen = i;
      });
      g +=
        `<g class="m-${p.c}"><text x="${l}" y="${y0 - 9}" style="font-weight:600;fill:var(--ink)">${p.n}</text><text x="${l + p.n.length * 7 + 8}" y="${y0 - 9}">${p.unit}</text>` +
        ticks(lo, hi, hgt < 70 ? 2 : 3, p.steps)
          .map(
            t =>
              `<line class="g" x1="${l}" x2="${W - r}" y1="${Y(t)}" y2="${Y(t)}"/><text x="${l - 7}" y="${Y(t) + 4}" text-anchor="end">${p.f(t)}</text>`,
          )
          .join('') +
        (p.fill
          ? `<path class="ar" d="${d.replace(/M/g, (m, i) => (i ? 'L' : 'M'))}L${X(n - 1)},${y0 + hgt}L${X(0)},${y0 + hgt}Z"/>`
          : '') +
        `<path class="ln" pathLength="1" d="${d}"/>` +
        (p.ref
          ? `<line class="rf" x1="${l}" x2="${W - r}" y1="${Y(p.ref.v)}" y2="${Y(p.ref.v)}"/><text class="rl" x="${l + 6}" y="${Y(p.ref.v) - 6}">${p.ref.n}</text>`
          : '') +
        '</g>';
      top = y0 + hgt;
      return Y;
    });
    return {
      svg: g,
      n,
      base: H - b,
      near: x => Math.round(((x - l) / iw) * (n - 1)),
      at: i => ({
        x: X(i),
        dots: P.map((p, k) => (p.v[i] == null ? null : [X(i), Ys[k](p.v[i]), `var(--${p.c})`])).filter(Boolean),
        title: mmss((i + 0.5) * c.step) + (cum ? `, ${dist(cum[i] / 1000)}` : ''),
        rows: P.filter(p => p.v[i] != null).map(p => [`var(--${p.c})`, p.n, `${p.f(p.v[i])} ${p.unit}`]),
      }),
    };
  });
}
/* a year of days */
function heat(a, z, val, title, label, guess = () => false) {
  // a..z day numbers
  const first = a - dowM(a),
    max = Math.max(30, ...Array.from({ length: z - a + 1 }, (_, i) => val(a + i) || 0)),
    cut = [1, max * 0.22, max * 0.42, max * 0.68],
    lv = v => (v ? cut.filter(c => v >= c).length || 1 : 0),
    wk = Math.ceil((z - first + 1) / 7),
    today = nowDay();
  const size = W => {
      const rows = W < 620 ? 2 : 1,
        per = Math.ceil(wk / rows),
        cs = Math.min(27, (W - 32) / per);
      return { rows, per, cs, hgt: cs * 7 + 30 };
    },
    el = plot(178, label, W => {
      const { rows, per, cs, hgt } = size(W),
        l = 32;
      el.style.minHeight = Math.ceil(rows * hgt) + 'px';
      let g = '',
        prev = -1;
      for (let r = 0; r < rows; r++) {
        const y0 = r * hgt + 20;
        g += ['Mon', 'Wed', 'Fri'].map((t, k) => `<text x="0" y="${y0 + cs * (k * 2) + cs * 0.75}">${t}</text>`).join('');
      }
      for (let d = a; d <= z; d++) {
        const w = Math.floor((d - first) / 7),
          r = Math.floor(w / per),
          q = w % per,
          x = l + q * cs,
          y = r * hgt + 20 + dowM(d) * cs,
          v = val(d),
          m = ut(d).getUTCMonth();
        if (m !== prev) {
          prev = m;
          if (ut(d).getUTCDate() < 8 && x < W - 24) g += `<text x="${x}" y="${r * hgt + 11}">${MON[m]}</text>`;
        }
        g += `<rect class="l${lv(v)}${d === today ? ' now' : ''}${guess(d) ? ' e' : ''}" data-i="${d - a}" x="${(x + 1).toFixed(1)}" y="${(y + 1).toFixed(1)}" width="${(cs - 2).toFixed(1)}" height="${(cs - 2).toFixed(1)}" rx="${Math.min(4, cs / 4)}"/>`;
      }
      return {
        svg: `<g class="hm">${g}</g>`,
        n: z - a + 1,
        near: (x, y) => {
          const r = Math.floor(y / hgt),
            i = Math.floor((x - l) / cs),
            k = Math.floor((y - r * hgt - 20) / cs);
          if (i < 0 || i >= per || k < 0 || k > 6) return -1;
          return first + (r * per + i) * 7 + k - a;
        },
        at: i => ({ on: `[data-i="${i}"]`, title: dFull(a + i), rows: title(a + i) }),
      };
    }),
    g0 = size(Math.max(280, ($('#main').clientWidth || innerWidth) - 76));
  el.style.minHeight = Math.ceil(g0.rows * g0.hgt) + 'px';
  return el;
}
function ring(v, max) {
  const r = 44;
  return `<svg viewBox="0 0 100 100" aria-hidden="true"><circle class="rt" cx="50" cy="50" r="${r}" stroke-width="7"/><circle class="rg" pathLength="1" cx="50" cy="50" r="${r}" stroke-width="7" style="--v:${clamp(v / max, 0.001, 0.999)}"/></svg>`;
}
const row = (k, f, v, t, cls = '') =>
  `<div class="hb ${cls}"${t ? ` data-t="${esc(t)}"` : ''}><span class="k">${esc(k)}</span><span class="tr"><i style="width:${clamp(f * 100, 0, 100).toFixed(1)}%"></i></span><b>${esc(v)}</b></div>`;

/* the cloud: every dot is a session, a note or a plan; it turns slowly, and slows under the pointer */
function cloudOf(nodes, links) {
  const box = h('div', 'cloud'),
    cv = h('canvas');
  box.append(cv);
  box.tabIndex = 0;
  box.setAttribute('role', 'img');
  box.setAttribute('aria-label', `${nodes.length} linked dots: sessions, notes and plans. The list beside it has the same items.`);
  const g = cv.getContext('2d'),
    still = matchMedia('(prefers-reduced-motion:reduce)').matches;
  let a = 0.4,
    tilt = 0.28,
    sp = 0.0022,
    mx = null,
    my = null,
    hot = -1,
    drag = null;
  const G = Math.PI * (3 - Math.sqrt(5)),
    cnt = {};
  nodes.forEach(o => {
    const q = o.kind === 'session' ? 1 : o.kind === 'note' ? 0.62 : 0.36,
      tot = nodes.filter(x => x.kind === o.kind).length,
      i = (cnt[o.kind] = (cnt[o.kind] ?? -1) + 1),
      y = tot < 2 ? 0.2 : 1 - (2 * (i + 0.5)) / tot,
      r = Math.sqrt(1 - y * y),
      t = G * i + q * 5;
    o.p = [Math.cos(t) * r * q, y * q, Math.sin(t) * r * q];
  });
  const near = nodes.map((_, i) => new Set(links.filter(l => l.includes(i)).flat()));
  function frame() {
    if (!cv.isConnected) return;
    const W = box.clientWidth,
      H = box.clientHeight,
      dp = Math.min(2, devicePixelRatio || 1);
    if (cv.width !== Math.round(W * dp)) cv.width = Math.round(W * dp);
    if (cv.height !== Math.round(H * dp)) cv.height = Math.round(H * dp);
    g.setTransform(dp, 0, 0, dp, 0, 0);
    g.clearRect(0, 0, W, H);
    if (!still && !drag) a += hot >= 0 ? sp * 0.15 : sp;
    const R = Math.min(W, H) * 0.43,
      ca = Math.cos(a),
      sa = Math.sin(a),
      ct = Math.cos(tilt),
      st = Math.sin(tilt),
      css = getComputedStyle(box),
      ink = css.getPropertyValue('--ink').trim() || '#fff',
      hi = css.getPropertyValue('--acc').trim() || '#6B93FF';
    const Q = nodes.map(o => {
      const [x, y, z] = o.p,
        x1 = x * ca + z * sa,
        z1 = z * ca - x * sa,
        y1 = y * ct - z1 * st,
        z2 = z1 * ct + y * st,
        k = 1.9 / (2.6 - z2);
      return [W / 2 + x1 * R * k * 1.25, H / 2 + y1 * R * k * 1.15, z2, k];
    });
    if (mx != null) {
      hot = -1;
      let m = 420;
      Q.forEach((q, i) => {
        const e = (q[0] - mx) ** 2 + (q[1] - my) ** 2;
        if (e < m) {
          m = e;
          hot = i;
        }
      });
    }
    g.lineWidth = 1;
    for (const [i, j] of links) {
      const lit = hot === i || hot === j;
      g.globalAlpha = lit ? 0.9 : hot >= 0 ? 0.08 : 0.1 + (0.12 * (Q[i][2] + Q[j][2] + 2)) / 4;
      g.strokeStyle = lit ? hi : ink;
      g.beginPath();
      g.moveTo(Q[i][0], Q[i][1]);
      g.lineTo(Q[j][0], Q[j][1]);
      g.stroke();
    }
    [...Q.keys()]
      .sort((i, j) => Q[i][2] - Q[j][2])
      .forEach(i => {
        const q = Q[i],
          o = nodes[i],
          lit = hot < 0 || hot === i || near[hot].has(i);
        g.globalAlpha = lit ? clamp(0.45 + (0.5 * (q[2] + 1)) / 2, 0.3, 1) : 0.16;
        g.fillStyle = o.kind === 'plan' ? hi : ink;
        const r = (o.kind === 'session' ? 3 + Math.min(4, (o.w || 0) / 28) : o.kind === 'note' ? 5.5 : 7) * q[3];
        g.beginPath();
        if (o.kind === 'note') g.rect(q[0] - r * 0.8, q[1] - r * 0.8, r * 1.6, r * 1.6);
        else g.arc(q[0], q[1], r, 0, 7);
        g.fill();
        if (hot === i) {
          g.globalAlpha = 1;
          g.lineWidth = 2;
          g.strokeStyle = hi;
          g.beginPath();
          g.arc(q[0], q[1], r + 5, 0, 7);
          g.stroke();
          g.lineWidth = 1;
        }
      });
    g.globalAlpha = 1;
    if (!still || mx != null || drag) requestAnimationFrame(frame);
    else box._idle = true;
  }
  const wake = () => {
    if (box._idle) {
      box._idle = false;
      requestAnimationFrame(frame);
    }
  };
  box.addEventListener('pointermove', e => {
    const r = box.getBoundingClientRect();
    mx = e.clientX - r.left;
    my = e.clientY - r.top;
    if (drag) {
      a = drag.a + (e.clientX - drag.x) * 0.008;
      tilt = clamp(drag.t + (e.clientY - drag.y) * 0.006, -1, 1);
    }
    wake();
    requestAnimationFrame(() => {
      if (hot >= 0) {
        const o = nodes[hot];
        showTip({ title: o.title, rows: o.sub ? [['', '', o.sub]] : [] }, e.clientX, e.clientY);
      } else hideTip();
    });
  });
  box.addEventListener('pointerdown', e => {
    drag = { x: e.clientX, y: e.clientY, a, t: tilt };
  });
  addEventListener('pointerup', () => {
    drag = null;
  });
  box.addEventListener('pointerleave', () => {
    mx = null;
    hot = -1;
    hideTip();
  });
  requestAnimationFrame(frame);
  return box;
}
