/* ===== which screens can this data fill? ===== */
const can = id => {
  if (!S.data) return false;
  const d = D().d;
  const has = (...k) => k.some(x => d.col[x]);
  return id === 'food'
    ? has('protein', 'kcal')
    : id === 'session'
      ? Object.keys(d.curve).length > 0
      : id === 'workouts'
        ? d.sessions.length > 0
        : id === 'health'
          ? has('asleep', 'hrv', 'rhr', 'vo2', 'weight')
          : id === 'tennis'
            ? onCourt(D()).length > 0
            : true;
};
const order = () => {
  // your order; a screen added since you chose it goes in where it normally sits
  const o = S.set.order.filter(x => TAB[x] && x !== 'today');
  TABS.forEach(([x], i) => {
    if (x !== 'today' && !o.includes(x)) o.splice(o.indexOf(TABS[i - 1][0]) + 1, 0, x);
  });
  return ['today', ...o];
};
const shown = () => (S.pub ? ['tennis', 'calendar', 'year'] : order().filter(x => x === 'today' || (can(x) && !S.set.off.includes(x))));

/* ===== the look ===== */
let ownPhoto = '';
function applyLook() {
  const s = S.set,
    b = document.body,
    dark = LOOKS[s.look]?.[1] ?? 1,
    a = ACC[s.acc] || ACC.blue;
  b.dataset.look = LOOKS[s.look] ? s.look : 'glass';
  b.style.setProperty('--acc', dark ? a[2] : a[1]);
  const pic = s.photo === 'own' && ownPhoto ? ownPhoto : `photos/${PICS[s.photo] ? s.photo : 'valley'}.jpg`;
  b.style.setProperty('--photo', `url("${pic}")`);
}

/* ===== drawing a screen ===== */
const main = $('#main'),
  rail = $('#rail');
function drawRail() {
  rail.hidden = !S.data;
  if (!S.data) return;
  const t = shown(),
    nm = (S.pub?.name || eff().name || 'You')
      .trim()
      .split(/\s+/)
      .map(x => x[0])
      .slice(0, 2)
      .join('')
      .toUpperCase();
  rail.innerHTML =
    `<span class="me" aria-hidden="true">${esc(nm)}</span>` +
    t
      .map(
        (x, i) =>
          `<button type="button" class="t${i > 3 ? ' wide' : ''}" data-go="${x}" data-t="${TAB[x]}" aria-label="${TAB[x]}"${x === S.tab ? ' aria-current="page"' : ''}>${ic(x)}</button>`,
      )
      .join('') +
    `<span class="gap"></span><button type="button" class="t set" data-do="load" data-t="Load a newer export" aria-label="Load a newer export">${ic('update')}</button><button type="button" class="t set" data-do="setup" data-t="Setup" aria-label="Setup">${ic('setup')}</button><button type="button" class="t more" data-do="menu" aria-label="All screens">${ic('more')}</button>`;
}
function render(anim = true) {
  hideTip();
  if (!S.data) return drawStart();
  if (!shown().includes(S.tab)) S.tab = shown()[0];
  const d = D();
  let r;
  try {
    r = SCR[S.tab](d);
  } catch (e) {
    console.error(e);
    r = {
      say: ['This screen could not be drawn.', ''],
      cs: [],
      none: 'Something in this export surprised the page. The other screens still work. Tell Claude this message: ' + (e.message || e),
    };
  }
  const old = nowDay() - dn(d.d.end),
    at = new Date(d.d.pulled),
    cs = (r.cs || []).filter(Boolean);
  document.body.classList.toggle('quiet', !anim);
  main.className = '';
  main.innerHTML = `<div class="banner" aria-hidden="true"></div>${S.sample ? '<div class="note"><span class="pill warn">Sample data, not yours</span><span class="long">A made-up athlete, so you can look around.</span><button type="button" class="btn s" data-do="own">Load my own data</button></div>' : S.pub ? `<div class="note"><span class="pill">${esc(S.pub.name)}’s tennis</span><span class="long">From Apple Watch and SwingVision, updated ${dFull(dn(S.data.end))}.</span><button type="button" class="btn q s" data-do="own">Load my own data</button></div>` : S.cloudNote ? `<div class="note"><span class="pill warn">Not synced</span><span>${esc(S.cloudNote)}</span></div>` : ''}
   <div class="top"><div class="say"><p class="when"><span>${dFull(nowDay())}</span>${S.sample || S.pub ? '' : old > 2 ? `<span class="pill warn">Data is ${old} days old</span><button type="button" class="btn q s" data-do="${d.d.live ? 'pickup' : 'load'}">${d.d.live ? 'Check pickup' : 'Update'}</button>` : `<span class="pill">Data from ${dShort(dn(d.d.end))}, ${pad(at.getHours())}:${pad(at.getMinutes())}</span>`}</p><h1 tabindex="-1">${esc(r.say[0])} <em>${esc(r.say[1] || '')}</em></h1><p class="facts">${(
     r.facts || []
   )
     .filter(Boolean)
     .map(x => `<span>${esc(x)}</span>`)
     .join('')}</p></div></div>`;
  if (r.side) $('.top', main).append(r.side);
  if (r.filters) {
    main.append(r.filters);
    const row = $('.spans', r.filters),
      on = $('[aria-pressed=true]', row);
    if (on) row.scrollLeft = on.offsetLeft - row.clientWidth / 2 + on.offsetWidth / 2;
  }
  const g = h('div', 'grid');
  cs.forEach((c, i) => {
    c.style.setProperty('--n', i);
    g.append(c);
  });
  if (!cs.length && r.none) g.append(card({ span: 4, title: 'Nothing here yet', body: `<p>${esc(r.none)}</p>` }));
  main.append(g);
  lay(g);
  drawRail();
  if (anim) countUp(g);
}
const redo = () => {
  _D = null;
  applyLook();
  render(false);
};
function countUp(root) {
  if (matchMedia('(prefers-reduced-motion:reduce)').matches) return;
  const L = $$('[data-n]', root)
      .map(e => [e, +e.dataset.n, FM[e.dataset.f || 'int']])
      .filter(x => x[2] !== clock && isFinite(x[1])),
    t0 = performance.now();
  (function step(t) {
    const p = clamp((t - t0) / 800, 0, 1),
      k = 1 - (1 - p) ** 3;
    for (const [e, n, f] of L) e.textContent = f(n * k);
    if (p < 1 && L[0]?.[0].isConnected) requestAnimationFrame(step);
  })(t0);
}
function go(tab) {
  if (location.hash.slice(1) !== tab) location.hash = tab;
  else {
    S.tab = tab;
    render();
  }
}
addEventListener('hashchange', () => {
  const t = location.hash.slice(1);
  if (TAB[t] && S.data) {
    S.tab = t;
    render();
    scrollTo(0, 0);
    $('h1', main)?.focus({ preventScroll: true });
  }
});
let laid = 0;
addEventListener('resize', () => {
  clearTimeout(laid);
  laid = setTimeout(() => {
    const g = $('.grid', main);
    if (g) lay(g);
  }, 80);
});

/* cards lean toward the pointer, and the photo shifts a little behind them */
if (matchMedia('(hover:hover)').matches && !matchMedia('(prefers-reduced-motion:reduce)').matches) {
  let hot = null;
  document.addEventListener(
    'pointermove',
    e => {
      const sky = $('.sky i');
      sky.style.setProperty('--px', (0.5 - e.clientX / innerWidth) * 14 + 'px');
      sky.style.setProperty('--py', (0.5 - e.clientY / innerHeight) * 10 + 'px');
      const c = e.target.closest?.('.card');
      if (hot && hot !== c) {
        hot.style.setProperty('--rx', '0deg');
        hot.style.setProperty('--ry', '0deg');
      }
      hot = c;
      if (!c || S.set.look === 'editorial') return;
      const r = c.getBoundingClientRect(),
        x = clamp((e.clientX - r.left) / r.width, 0, 1),
        y = clamp((e.clientY - r.top) / r.height, 0, 1),
        k = 2.6 * Math.min(1, 420 / r.width);
      c.style.setProperty('--ry', ((x - 0.5) * 2 * k).toFixed(2) + 'deg');
      c.style.setProperty('--rx', ((0.5 - y) * 2 * Math.min(2.2, 420 / r.height)).toFixed(2) + 'deg');
      c.style.setProperty('--mx', x * 100 + '%');
      c.style.setProperty('--my', y * 100 + '%');
    },
    { passive: true },
  );
}

/* ===== first screen ===== */
function drawStart() {
  rail.hidden = true;
  main.className = 'plain';
  const looking = cloud.state === 'wait';
  if (looking && !window.claude && keyOf()) {
    main.innerHTML = '<div class="start"><div><h1 tabindex="-1">Opening your dashboard…</h1></div></div>';
    return;
  }
  main.innerHTML = `<div class="start"><div><h1 tabindex="-1">Your Apple Watch data, on one page.</h1><p class="lead">Sleep, recovery, every workout and your whole year, drawn from your own Apple Health export. The file is opened here in your browser and is never uploaded.</p></div>
  <div class="panel"><ol class="steps"><li><span>On your iPhone, open <b>Health</b> and tap your picture at the top right.</span></li><li><span>Tap <b>Export All Health Data</b>, then <b>Export</b>. It can take a few minutes.</span></li><li><span><b>AirDrop</b> export.zip to your Mac, or <b>Save to Files</b> and open this page on your phone.</span></li></ol><div class="do"><button type="button" class="btn" data-do="load">${ic('update')}Choose export.zip</button><button type="button" class="btn q" data-do="sample">See it with sample data</button>${court ? `<button type="button" class="btn q" data-do="pub">${esc(court.name)}’s tennis</button>` : ''}${window.claude ? '' : '<button type="button" class="btn q" data-do="key">I have a key</button>'}</div><p class="fine">${looking ? 'Checking your account for a dashboard you saved on another device…' : 'You can also drop the file anywhere on this page. Leave it zipped, so your routes come along. A copy saved from this dashboard opens the same way.'}</p></div></div>`;
}
/* A site can show one person's tennis to everyone who opens it. public/tennis.json holds those sessions and nothing else;
   tools/make-tennis.mjs writes it. */
let court = null;
async function findPublic() {
  try {
    const r = await fetch('tennis.json');
    court = r.ok ? await r.json() : null;
  } catch (e) {
    court = null;
  }
  return !!court?.sessions?.length;
}
/* sessions that arrived by themselves since the page was built */
async function addNew() {
  try {
    const { at, sessions } = await (await fetch('api/tennis')).json(),
      fresh = sessions.filter(r => !court.sessions.some(x => Math.abs(startOf(x[0]) - startOf(r[0])) < 10)),
      day = isoOf(dayAt(at));
    if (day <= court.end && !fresh.length) return;
    court.sessions = [...court.sessions, ...fresh].sort((a, b) => (a[0] < b[0] ? -1 : 1));
    court.end = [court.end, day, court.sessions.at(-1)[0].slice(0, 10)].sort().pop();
    if (S.pub) showPublic(false);
  } catch (e) {
    /* no store behind this site, or it can't be reached: the page shows what it was built with */
  }
}
function showPublic(top = true) {
  const day = t => t.slice(0, 10);
  S.data = {
    ...{ v: 1, pulled: court.end + 'T00:00:00Z', start: day(court.sessions[0][0]), end: court.end, age: null, height: null, at: 0 },
    ...{ counts: {}, col: {}, seg: {}, curve: {}, sources: [] },
    sessions: court.sessions.map(([t, min, shots, km, kcal, hr, sv], i) => ({
      ...{ id: 'p' + i, ty: 'Tennis', d: day(t), at: startOf(t) % 1440, s: min * 60, shots, km, kcal, hr, sv },
    })),
  };
  S.pub = { name: court.name };
  S.sample = false;
  _D = null;
  render(top);
  if (top) scrollTo(0, 0);
}
async function openSample() {
  const b = $('[data-do=sample]');
  if (b) {
    b.disabled = true;
    b.textContent = 'Opening…';
  }
  try {
    const d = await (await fetch('sample.json')).json();
    S.data = freshen(d);
    S.sample = true;
    S.pub = null;
    _D = null;
    S.tab = 'today';
    if (location.hash.slice(1) !== 'today') history.replaceState(null, '', '#today');
    render();
    scrollTo(0, 0);
  } catch (e) {
    if (b) {
      b.disabled = false;
      b.textContent = 'Could not open the sample. Try again';
    }
  }
}
function freshen(d) {
  // slide the sample's dates, by whole weeks, so it ends today
  const t = nowDay(),
    end = dn(d.end),
    k = Math.ceil((t - end) / 7) * 7,
    mv = x => isoOf(dn(x) + k);
  d.start = mv(d.start);
  d.end = isoOf(t);
  const n = t - dn(d.start) + 1;
  for (const c in d.col) d.col[c].length = Math.min(d.col[c].length, n);
  d.seg = Object.fromEntries(Object.entries(d.seg).map(([x, v]) => [mv(x), v]));
  d.sessions = d.sessions.map(s => ({ ...s, d: mv(s.d) })).filter(s => dn(s.d) <= t);
  d.swing = d.swing.map(r => ({ ...r, t: mv(r.t.slice(0, 10)) + r.t.slice(10) }));
  d.sources = d.sources.map(s => ({ ...s, first: mv(s.first), last: isoOf(Math.min(t, dn(s.last) + k)) }));
  d.pulled = new Date().toISOString();
  return d;
}

/* ===== loading an export ===== */
const pick = $('#file'),
  load = $('#load');
let worker = null;
function askFile() {
  pick.value = '';
  pick.click();
}
pick.onchange = () => {
  if (pick.files[0]) importFile(pick.files[0]);
};
const loadBox = html => {
  load.innerHTML = `<div class="sec" style="border:0;padding:26px;gap:16px">${html}</div>`;
  if (!load.open) load.showModal();
};
const WHY = {
  'not-zip': 'That file isn’t an Apple Health export. Pick the export.zip your iPhone made, without renaming what’s inside.',
  'no-xml': 'This zip has no Apple Health file in it. Export again from the Health app and pick export.zip.',
  'not-health': 'That XML file isn’t from Apple Health. Pick export.zip instead.',
  'old-browser': 'This browser is too old to open the zip. Use Safari 16.4 or later, or a current Chrome, Edge or Firefox.',
  empty: 'The file opened, but there’s no sleep, activity or workout data in it.',
  'not-copy': 'That file isn’t a copy saved from this dashboard. Its name starts with “dashboard-copy”.',
};
function reader() {
  // the reader runs in a worker; if the frame forbids one, it runs right here
  const src = $('#reader').textContent;
  try {
    const w = new Worker(URL.createObjectURL(new Blob([src], { type: 'text/javascript' })));
    return w;
  } catch (e) {
    if (!window._read) {
      const s = h('script');
      s.textContent = `(()=>{${src};window._read=readExport})()`;
      document.head.append(s);
    }
    const w = {
      postMessage(m) {
        window
          ._read(m.file, (stage, f, a, b) => w.onmessage({ data: { stage, f, a, b } }), m.routes)
          .then(
            data => w.onmessage({ data: { data } }),
            er => w.onmessage({ data: { error: er.message } }),
          );
      },
      terminate() {},
    };
    return w;
  }
}
/* gives the person a file; returns what to tell them */
async function saveFile(name, type, body) {
  if (window.claude?.use) {
    try {
      const d = await claude.use('downloads');
      if (!d) return 'This view can’t save files. Open the page in a browser and try again.';
      await d.save({ filename: name, data: body });
      return 'Saved.';
    } catch (e) {
      return e?.code === 'declined' ? 'Nothing was saved.' : 'The file could not be saved. Try again in a moment.';
    }
  }
  const a = h('a');
  a.href = URL.createObjectURL(new Blob([body], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 6e4);
  return 'Saved.';
}
/* A copy holds the whole dashboard in one small file, for a device or address that doesn't share this one's storage. */
async function saveCopy() {
  const body = { kind: 'dashboard-copy', v: 1, data: S.data, swing: S.swing, set: S.set, ticks: S.ticks, hist: S.hist },
    said = await saveFile(`dashboard-copy-${isoOf(nowDay())}.json`, 'application/json', JSON.stringify(body)),
    p = $('#copymsg');
  if (p) p.textContent = said === 'Saved.' ? 'Saved. It is your health data, so keep the file private.' : said;
}
async function saveTable(b, list) {
  const was = b.textContent;
  b.textContent =
    b.dataset.do === 'days'
      ? await saveFile(`days-${isoOf(nowDay())}.csv`, 'text/csv', daysCsv(D()))
      : await saveFile(`sessions-${isoOf(nowDay())}.csv`, 'text/csv', sessionsCsv(list));
  setTimeout(() => (b.textContent = was), 4000);
}
async function openCopy(file) {
  let c = null;
  try {
    c = JSON.parse(await file.text());
  } catch (e) {
    /* handled below: not a copy */
  }
  if (c?.kind !== 'dashboard-copy' || !c.data?.col || !Array.isArray(c.data.sessions)) return loadFailed('not-copy');
  S.data = c.data;
  S.sample = false;
  S.pub = null;
  S.swing = c.swing || null;
  S.set = { ...BLANK, ...c.set, sync: S.set.sync };
  S.ticks = c.ticks || {};
  S.hist = c.hist || [];
  _D = null;
  for (const k of ['data', 'swing', 'ticks', 'hist']) disk.set(k, S[k]);
  keep();
  keepStored();
  if (load.open) load.close();
  applyLook();
  S.tab = 'today';
  history.replaceState(null, '', '#today');
  render();
  scrollTo(0, 0);
  if (S.set.sync) share();
}
/* asks the browser not to clear this page's storage when space runs low */
const keepStored = () => cloud.state !== 'on' && navigator.storage?.persist?.().catch(() => {});
function loadFailed(m) {
  worker?.terminate();
  worker = null;
  loadBox(
    `<h2 style="font-size:20px;font-weight:600">That didn’t work</h2><p class="err">${esc(WHY[m] || 'The page stopped while reading this file. Tell Claude this message and it can fix it: ' + m)}</p><div class="do"><button type="button" class="btn" data-do="load">Choose another file</button><button type="button" class="btn q" data-do="cancel">Close</button></div>`,
  );
}
function importFile(file, routes = []) {
  if (/\.json$/i.test(file.name)) return openCopy(file);
  const mb = v => (v > 1e9 ? two(v / 1e9) + ' GB' : int(v / 1e6) + ' MB');
  loadBox(
    `<h2 style="font-size:20px;font-weight:600">Reading your export</h2><div class="prog"><i></i></div><p class="sub" id="ltxt" aria-live="polite">Opening ${esc(file.name)}…</p><p class="fine">Keep this page open. A few years of data takes well under a minute on a laptop, longer on a phone.</p><button type="button" class="btn q s" data-do="cancel" style="justify-self:start">Cancel</button>`,
  );
  worker?.terminate();
  worker = reader();
  const bar = $('.prog i', load),
    txt = $('#ltxt');
  const fail = loadFailed;
  worker.onerror = e => fail(e.message || 'reader stopped');
  worker.onmessage = async e => {
    const m = e.data;
    if (m.error) return fail(m.error);
    if (m.stage === 'read') {
      bar.style.width = m.f * 90 + '%';
      txt.textContent = `${mb(m.a)} of ${mb(m.b)} read`;
      return;
    }
    if (m.stage === 'sum') {
      bar.style.width = 90 + m.f * 10 + '%';
      txt.textContent = 'Adding up nights, sessions and routes…';
      return;
    }
    worker.terminate();
    worker = null;
    const d = m.data;
    d.at = Date.now();
    if (mine() && !S.hist.length) S.hist = [marks(D())];
    S.data = d;
    S.sample = false;
    S.pub = null;
    _D = null;
    S.hist = [...S.hist.filter(x => x.pulled !== d.pulled), marks(D())].slice(-12);
    await disk.set('data', d);
    disk.set('hist', S.hist);
    keepStored();
    S.tab = 'today';
    history.replaceState(null, '', '#today');
    render();
    scrollTo(0, 0);
    const got = `${plural(dn(d.end) - dn(d.start) + 1, 'day')} and ${plural(D().ses.filter(x => !x.sv && !x.est).length, 'workout')} are in.`;
    if (cloud.state === 'wait') await Promise.race([booted, wait(4000)]);
    if (S.set.sync !== null || cloud.state !== 'on') {
      load.close();
      if (S.set.sync) share();
      return;
    }
    loadBox(
      `<h2 style="font-size:22px;font-weight:600">${got}</h2><p>Where should your numbers live?</p><div style="display:grid;gap:10px"><button type="button" class="btn" data-do="sync-on">On all my devices</button><p class="fine">Saves the daily summary to this page’s private storage in your Claude account, so your phone and laptop both show it. The export itself is never saved, and routes are kept as outlines without coordinates. Claude can read the summary when you ask it for coaching.</p><button type="button" class="btn q" data-do="sync-off">Only on this device</button><p class="fine">Nothing about your health leaves this browser. Load the export again on any other device.</p></div>`,
    );
  };
  worker.postMessage({ file, routes });
}
/* shot counts are pasted in, because SwingVision's free plan has no export */
function askSwing() {
  loadBox(
    `<h2 style="font-size:20px;font-weight:600">Shot counts from SwingVision</h2><ol class="steps"><li><span>On a computer, log in at <a href="https://swing.vision" target="_blank" rel="noopener">swing.vision</a>, click your picture and choose <b>Profile</b>.</span></li><li><span>Scroll down until no more sessions load. For an update, the first page is enough.</span></li><li><span>Select the whole page, copy it, and paste it here.</span></li></ol><label class="fld">Your copied page<textarea id="swing" rows="5" style="padding:10px 11px;border-radius:12px;border:1px solid var(--hair);background:var(--track);color:var(--ink)"></textarea></label><p class="fine" id="swmsg" aria-live="polite">Only the date, length, shots, distance, energy and heart rate are kept.</p><div class="do"><button type="button" class="btn" data-do="swing-add">Add shots</button><button type="button" class="btn q" data-do="cancel">Close</button></div>`,
  );
}
function addSwing() {
  const fresh = readSwing($('#swing').value),
    old = S.swing?.rows || [],
    say = $('#swmsg');
  if (!fresh.length) {
    say.className = 'err';
    say.textContent = 'No sessions in that text. Copy the page that lists your sessions, from the top of My Sessions down.';
    return;
  }
  const rows = mergeSwing(old, fresh);
  setSwing(rows);
  if (S.set.sync) cloud.save('swing', packed());
  say.className = 'fine';
  say.textContent = `${plural(fresh.length, 'session')} read, ${rows.length - old.length || 'none'} of them new.`;
  $('#swing').value = '';
  if (mine()) redo();
}
async function share() {
  try {
    await pushSummary();
    S.cloudNote = '';
  } catch (e) {
    S.cloudNote =
      'Your numbers are saved on this device, but the copy for your other devices did not go through. Switch it off and on in Setup to try again.';
  }
  if (S.cloudNote) render(false);
}
for (const ev of ['dragover', 'dragleave', 'drop'])
  addEventListener(ev, async e => {
    e.preventDefault();
    document.body.classList.toggle('over', ev === 'dragover');
    if (ev !== 'drop') return;
    const en = [...e.dataTransfer.items].map(i => i.webkitGetAsEntry?.()).find(x => x?.isDirectory),
      f = e.dataTransfer.files[0];
    if (!en) {
      if (f) importFile(f);
      return;
    }
    const files = [],
      walk = async d => {
        const r = d.createReader();
        for (;;) {
          const l = await new Promise((a, b) => r.readEntries(a, b));
          if (!l.length) break;
          for (const x of l) x.isDirectory ? await walk(x) : files.push(await new Promise((a, b) => x.file(a, b)));
        }
      };
    await walk(en);
    const x = files.filter(f => /\.xml$/i.test(f.name) && !/_cda\.xml$/i.test(f.name)).sort((a, b) => b.size - a.size)[0];
    if (x)
      importFile(
        x,
        files.filter(f => /\.gpx$/i.test(f.name)),
      );
  });

/* ===== setup ===== */
const setup = $('#setup'),
  ABOUT = {
    today: 'Readiness, this week, last workout, countdown, checklist',
    health: 'Sleep, HRV, resting heart rate, vitals, weight',
    tennis: 'Time on court, shots, heart rate, recovery, personal bests',
    workouts: 'Sessions, load and fitness, sport split, zones',
    session: 'One session: heart rate, pace, height, splits, drift',
    calendar: 'This month, planned next to logged',
    races: 'Phases, zones, fastest efforts',
    year: 'Every day you trained, by month and by sport',
    food: 'Macros against targets',
    memory: 'Goals, notes and sessions as a 3D cloud',
    sources: 'Each device, how fresh, days of data',
  };
function openSetup(sec) {
  drawSetup();
  if (!setup.open) setup.showModal();
  $('#sec-' + sec, setup)?.scrollIntoView({ block: 'start' });
}
function drawSetup() {
  const s = S.set,
    y = setup.scrollTop,
    f = (k, l, t = '', x = '') =>
      `<label class="fld">${l}<input data-f="${k}" id="f-${k.replace('.', '-')}" value="${esc(k.split('.').reduce((o, q) => o?.[q], s) || '')}" autocomplete="off" ${t}>${x}</label>`,
    SW = {
      glass: ['url(photos/valley-s.jpg) center/cover', 'rgba(20,23,26,.6)'],
      color: ['url(photos/pier-s.jpg) center/cover', '#2DD4BF'],
      calm: ['#F5F3EF', '#fff'],
      editorial: ['#F5F3EF', '#161616'],
      night: ['#121314', '#34363A'],
      kinetic: ['#fff', '#0A0A0A'],
    },
    dark = LOOKS[s.look][1],
    cr = PICS[s.photo];
  setup.innerHTML = `<div class="hd"><h2>Setup</h2><button type="button" class="btn s" data-do="done">Done</button></div>
  <section class="sec" id="sec-look"><h3>Look</h3><div class="looks">${Object.entries(LOOKS)
    .map(
      ([k, [n]]) =>
        `<button type="button" data-look-is="${k}" aria-pressed="${s.look === k}"><i style="background:${SW[k][0]};--k1:${SW[k][1]}"></i>${n}</button>`,
    )
    .join('')}</div><div class="dots" role="group" aria-label="Accent colour">${Object.entries(ACC)
    .map(
      ([k, [n, l, d]]) =>
        `<button type="button" style="--v:${dark ? d : l}" data-acc="${k}" aria-label="${n}" aria-pressed="${s.acc === k}"></button>`,
    )
    .join('')}</div>
   ${
     ['glass', 'color', 'editorial'].includes(s.look)
       ? `<div class="pics">${Object.entries(PICS)
           .map(
             ([k, [n]]) =>
               `<button type="button" data-photo="${k}" style="--v:url(photos/${k}-s.jpg)" aria-pressed="${s.photo === k}">${n}</button>`,
           )
           .join(
             '',
           )}<button type="button" class="own" data-photo="own" aria-pressed="${s.photo === 'own'}">My own photo</button></div>${cr ? `<p class="fine">Photo by ${esc(cr[1])}, <a href="${cr[2]}" target="_blank" rel="noopener">${/pexels/.test(cr[2]) ? 'Pexels' : 'Unsplash'}</a>, free to use.</p>` : '<p class="fine">Your photo stays on this device.</p>'}`
       : ''
   }</section>
  <section class="sec" id="sec-tabs"><h3>Screens</h3><p class="hint">Switch screens on or off and put them in your order.</p><div>${order()
    .map((k, i, a) => {
      const ok = can(k);
      return `<div class="li"><button type="button" class="mini" data-up="${k}" aria-label="Move ${TAB[k]} up" ${i < 2 ? 'disabled' : ''}>${ic('up')}</button><button type="button" class="mini" data-dn="${k}" aria-label="Move ${TAB[k]} down" ${!i || i === a.length - 1 ? 'disabled' : ''}>${ic('down')}</button><span class="x">${TAB[k]}<small>${ok || k === 'today' ? ABOUT[k] : 'No data yet'}</small></span><input type="checkbox" class="sw" data-tab="${k}" aria-label="Show ${TAB[k]}" ${k === 'today' || (ok && !s.off.includes(k)) ? 'checked' : ''} ${k === 'today' || !ok ? 'disabled' : ''}></div>`;
    })
    .join(
      '',
    )}<div class="li"><span class="x" style="padding-left:88px">Strength<small>No data yet. An Apple Watch logs lifting time and heart rate, not sets or weights</small></span><input type="checkbox" class="sw" disabled aria-label="Strength"></div></div></section>
  <section class="sec" id="sec-you"><h3>You and your targets</h3><div class="two">${f('name', 'Name', 'maxlength="40"')}${f('sleepH', 'Sleep target, hours', 'inputmode="decimal"')}</div><div class="two">${f('weekH', 'Training a week, hours', 'inputmode="decimal" placeholder="none"')}<label class="fld">Units<select data-f="units" id="f-units">${[
    ['km-kg', 'km and kg'],
    ['mi-lb', 'miles and lb'],
    ['km-lb', 'km and lb'],
    ['mi-kg', 'miles and kg'],
  ]
    .map(([v, n]) => `<option value="${v}" ${v === s.unit + '-' + s.kg ? 'selected' : ''}>${n}</option>`)
    .join(
      '',
    )}</select></label></div><div class="two">${f('hrMax', 'Maximum heart rate', `inputmode="numeric" placeholder="${S.data ? 'auto: ' + D().hrMax : 'auto'}"`)}${f('hrRest', 'Resting heart rate', `inputmode="numeric" placeholder="${S.data ? 'auto: ' + int(D().rest) : 'auto'}"`)}</div><p class="fine">Zones follow the heart rate reserve method your Apple Watch uses. If you set zones by hand on the watch, enter your maximum here to match. Seven hours is the usual minimum advised for adults.</p></section>
  <section class="sec" id="sec-goals"><h3>Goals for 2027</h3>${f('big', 'The one thing that would make it a great year', 'maxlength="160"')}<div>${s.goals.map((g, i) => `<div class="li"><span class="x">${esc(g)}</span><button type="button" class="mini" data-del="goals" data-i="${i}" aria-label="Remove">${ic('x')}</button></div>`).join('')}</div><form class="add" data-add="goals"><label class="fld">Add a goal<input id="add-goals" maxlength="160" autocomplete="off" placeholder="Train five days most weeks"></label><button class="btn q s" style="justify-self:start">Add</button></form></section>
  <section class="sec" id="sec-races"><h3>Races</h3><div>${s.races.map((r, i) => `<div class="li"><span class="x">${esc(r.name)}<small>${dFull(dn(r.date))}${r.km ? ', ' + dist(+r.km) : ''}${r.goal ? ', goal ' + esc(r.goal) : ''}</small></span><button type="button" class="mini" data-del="races" data-i="${i}" aria-label="Remove ${esc(r.name)}">${ic('x')}</button></div>`).join('') || '<p class="fine">None yet.</p>'}</div><div id="rslot"></div></section>
  ${
    mine() && can('tennis')
      ? `<section class="sec" id="sec-fill"><h3>Tennis history</h3><p class="hint">Every day between these dates counts as a tennis day, inside these lengths. A day with a recording keeps it.</p><div class="two"><label class="fld">From<input type="date" data-fill="from" id="fl-from" value="${esc(s.fill?.from || '')}"></label><label class="fld">To<input type="date" data-fill="to" id="fl-to" value="${esc(s.fill?.to || '')}"></label></div><div class="two"><label class="fld">Shortest day, minutes<input data-fill="lo" id="fl-lo" inputmode="numeric" value="${s.fill?.lo || 60}" autocomplete="off"></label><label class="fld">Longest day, minutes<input data-fill="hi" id="fl-hi" inputmode="numeric" value="${s.fill?.hi || 120}" autocomplete="off"></label></div><label class="li"><span class="x">Skip days with little movement<small>Days when the watch logged under ${REST_DAY} exercise minutes</small></span><input type="checkbox" class="sw" data-fill="skip" ${s.fill?.skip ? 'checked' : ''}></label>${s.fill ? `<div class="do"><button type="button" class="btn q s" data-nofill>Clear</button><span class="fine">${plural(D().ses.filter(x => x.est).length, 'day')} added</span></div>` : ''}</section>`
      : ''
  }
  <section class="sec" id="sec-week"><h3>Weekly plan</h3><p class="hint">What each day is for, and roughly how long. Leave rest days blank.</p><datalist id="kinds">${['Easy run', 'Long run', 'Intervals', 'Tempo run', 'Strength', 'Easy ride', 'Long ride', 'Swim', 'Tennis', 'Yoga', 'Mobility', 'Walk'].map(x => `<option>${x}</option>`).join('')}</datalist><div style="display:grid;gap:8px">${seq(7, k => `<div class="wk"><span>${DOW[(k + 1) % 7]}</span><input data-w="${k}" data-j="0" id="w${k}a" list="kinds" maxlength="40" aria-label="${DOW[(k + 1) % 7]} session" value="${esc(s.week[k]?.[0] || '')}" autocomplete="off"><input data-w="${k}" data-j="1" id="w${k}b" inputmode="numeric" placeholder="min" aria-label="${DOW[(k + 1) % 7]} minutes" value="${esc(s.week[k]?.[1] || '')}" autocomplete="off"></div>`).join('')}</div></section>
  <section class="sec" id="sec-checks"><h3>Daily checklist</h3><div class="chips">${IDEAS.map(x => `<button type="button" class="chip" data-chip="${x}" aria-pressed="${s.checks.includes(x)}">${x}</button>`).join('')}</div><div>${s.checks
    .filter(x => !IDEAS.includes(x))
    .map(
      x =>
        `<div class="li"><span class="x">${esc(x)}</span><button type="button" class="mini" data-uncheck="${esc(x)}" aria-label="Remove">${ic('x')}</button></div>`,
    )
    .join(
      '',
    )}</div><form class="add" data-add="checks"><label class="fld">Add your own<input id="add-checks" maxlength="60" autocomplete="off"></label><button class="btn q s" style="justify-self:start">Add</button></form></section>
  ${can('food') ? `<section class="sec" id="sec-food"><h3>Food targets, per day</h3><div class="two">${f('food.protein', 'Protein, g', 'inputmode="numeric"')}${f('food.carbs', 'Carbs, g', 'inputmode="numeric"')}</div><div class="two">${f('food.fat', 'Fat, g', 'inputmode="numeric"')}${f('food.kcal', 'Calories, kcal', 'inputmode="numeric"')}</div></section>` : ''}
  ${pickupPanel()}
  <section class="sec" id="sec-data" style="border:0;padding-bottom:40px"><h3>Your data</h3><p class="fine">${mine() ? `Export from ${dFull(dn(S.data.end))}, ${plural(D().ses.filter(x => !x.sv && !x.est).length, 'workout')}.` : 'No export loaded.'} Your setup choices are saved ${cloud.own ? 'in your private store' : cloud.state === 'on' ? 'privately in your Claude account' : 'in this browser'}.</p><div class="do"><button type="button" class="btn s" data-do="load">${mine() ? 'Load a newer export' : 'Choose export.zip'}</button></div>${mine() ? `${window.claude ? `<label class="li"><span class="x">Show my numbers on all my devices<small>${cloud.state === 'on' ? 'Keeps the daily summary in this page’s private storage in your Claude account. The export is never saved, and routes are outlines without coordinates. Claude can read it when you ask for coaching.' : 'Needs a signed-in Claude account, which this view doesn’t have.'}</small></span><input type="checkbox" class="sw" data-sync ${s.sync ? 'checked' : ''} ${cloud.state === 'on' ? '' : 'disabled'}></label>` : ''}<p class="fine" id="copymsg" aria-live="polite">A copy puts your numbers, goals and plan in one small file. Open it in this dashboard on another device or web address to carry on there.</p><div class="do"><button type="button" class="btn q s" data-do="copy">Save a copy</button><button type="button" class="btn q s" data-do="days">Download every day as a table</button><button type="button" class="btn q s" data-do="wipe">Delete my health data</button></div>` : ''}</section>`;
  if (S.pub) for (const k of ['tabs', 'you', 'goals', 'races', 'week', 'checks']) $('#sec-' + k, setup).remove();
  if (S.pub) return;
  const wh = $('[data-f=weekH]', setup);
  if (s.weekMin) wh.value = +(s.weekMin / 60).toFixed(2);
  $('#rslot', setup).append(raceForm());
  const rf = $('#rslot form', setup),
    sub = rf.onsubmit;
  rf.onsubmit = e => {
    sub(e);
    drawSetup();
  };
  setup.scrollTop = y;
}
let late = 0;
const soon = () => {
  keep();
  clearTimeout(late);
  late = setTimeout(redo, 250);
};
setup.addEventListener('input', e => {
  const el = e.target,
    s = S.set,
    k = el.dataset.f;
  if (el.dataset.w) {
    const w = el.dataset.w,
      r = [...(s.week[w] || ['', ''])];
    r[+el.dataset.j] = +el.dataset.j ? parseInt(el.value) || '' : el.value.trim();
    s.week = { ...s.week, [w]: r[0] ? r : null };
    if (!s.weekAt) s.weekAt = nowDay();
    return soon();
  }
  if (el.dataset.fill) {
    const f = q => $('#fl-' + q, setup).value,
      lo = clamp(parseInt(f('lo')) || 60, 15, 300),
      hi = clamp(parseInt(f('hi')) || 120, 15, 300);
    s.fill =
      f('from') && f('to') && f('from') <= f('to')
        ? { from: f('from'), to: f('to'), lo: Math.min(lo, hi), hi: Math.max(lo, hi), skip: $('[data-fill=skip]', setup).checked }
        : null;
    return soon();
  }
  if (el.dataset.tab) {
    s.off = el.checked ? s.off.filter(x => x !== el.dataset.tab) : [...s.off, el.dataset.tab];
    return soon();
  }
  if ('open' in el.dataset) {
    s.open = el.checked;
    return keep();
  }
  if ('sync' in el.dataset) {
    s.sync = el.checked;
    keep();
    if (el.checked) share();
    else unshare();
    return;
  }
  if (!k) return;
  const n = parseFloat(String(el.value).replace(',', '.'));
  if (k === 'units') [s.unit, s.kg] = el.value.split('-');
  else if (k === 'weekH') s.weekMin = n > 0 ? Math.round(n * 60) : 0;
  else if (k === 'sleepH') s.sleepH = n >= 4 && n <= 12 ? n : 7;
  else if (k === 'hrMax') s.hrMax = n >= 120 && n <= 230 ? n : 0;
  else if (k === 'hrRest') s.hrRest = n >= 30 && n <= 110 ? n : 0;
  else if (k.startsWith('food.')) s.food = { ...s.food, [k.slice(5)]: n > 0 ? Math.round(n) : 0 };
  else s[k] = el.value.trim();
  soon();
});
async function unshare() {
  try {
    const m = (await cloud.doc('summary').get()).data();
    for (const n of ['summary', 'brief', 'hist', 'swing', ...seq(m?.parts || 0, i => `part-${m.gen}-${i}`)]) await cloud.doc(n).delete();
  } catch (e) {
    /* the switch stays off; the next change tries again */
  }
}
setup.addEventListener('submit', e => {
  const k = e.target.dataset.add;
  if (!k) return;
  e.preventDefault();
  const i = $('input', e.target),
    v = i.value.trim();
  if (!v || S.set[k].includes(v)) return;
  S.set[k] = [...S.set[k], v];
  keep();
  redo();
  drawSetup();
  $('#add-' + k, setup).focus();
});
setup.addEventListener('click', e => {
  if (e.target === setup) return setup.close();
  const b = e.target.closest('button');
  if (!b) return;
  if ('nofill' in b.dataset) {
    S.set.fill = null;
    keep();
    redo();
    return drawSetup();
  }
  const s = S.set,
    d = b.dataset,
    mv = (k, by) => {
      const o = order(),
        i = o.indexOf(k);
      [o[i], o[i + by]] = [o[i + by], o[i]];
      s.order = o;
    };
  if (d.lookIs) s.look = d.lookIs;
  else if (d.acc) s.acc = d.acc;
  else if (d.photo) {
    if (d.photo === 'own') return $('#pic').click();
    s.photo = d.photo;
  } else if (d.up) mv(d.up, -1);
  else if (d.dn) mv(d.dn, 1);
  else if (d.del) s[d.del] = s[d.del].filter((_, i) => i !== +d.i);
  else if (d.chip) s.checks = s.checks.includes(d.chip) ? s.checks.filter(x => x !== d.chip) : [...s.checks, d.chip];
  else if (d.uncheck) s.checks = s.checks.filter(x => x !== d.uncheck);
  else return;
  keep();
  redo();
  drawSetup();
});
$('#pic').onchange = async e => {
  const f = e.target.files[0];
  e.target.value = '';
  if (!f) return;
  try {
    const im = await createImageBitmap(f),
      k = Math.min(1, 2200 / Math.max(im.width, im.height)),
      c = h('canvas');
    c.width = im.width * k;
    c.height = im.height * k;
    c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
    const bl = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.84));
    await disk.set('photo', bl);
    if (ownPhoto) URL.revokeObjectURL(ownPhoto);
    ownPhoto = URL.createObjectURL(bl);
    S.set.photo = 'own';
    keep();
    redo();
    drawSetup();
  } catch (er) {
    drawSetup();
    const p = h('p', 'err fine', 'That picture could not be opened. Try a JPEG or PNG.');
    $('.pics', setup)?.after(p);
  }
};

/* ===== buttons anywhere on the page ===== */
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-do],[data-go]');
  if (!b) return;
  if (b.dataset.go) {
    $('#menu').close();
    return go(b.dataset.go);
  }
  const k = b.dataset.do;
  if (k === 'load') {
    if (setup.open) setup.close();
    $('#menu').close();
    askFile();
  } else if (k === 'sample') openSample();
  else if (k === 'pub') showPublic();
  else if (k === 'own') {
    S.pub = null;
    S.sample = false;
    S.data = null;
    _D = null;
    history.replaceState(null, '', '#today');
    render();
    scrollTo(0, 0);
  } else if (k === 'setup') {
    $('#menu').close();
    openSetup();
  } else if (k === 'done') setup.close();
  else if (k === 'cancel') {
    worker?.terminate();
    worker = null;
    load.close();
  } else if (k === 'sync-on' || k === 'sync-off') {
    S.set.sync = k === 'sync-on';
    keep();
    load.close();
    if (S.set.sync) share();
  } else if (k === 'menu') {
    $('#menu').innerHTML = `<ul>${shown()
      .map(x => `<li><button type="button" data-go="${x}"${x === S.tab ? ' aria-current="page"' : ''}>${ic(x)}${TAB[x]}</button></li>`)
      .join(
        '',
      )}<li><button type="button" data-do="load">${ic('update')}Load an export</button></li><li><button type="button" data-do="setup">${ic('setup')}Setup</button></li></ul>`;
    $('#menu').showModal();
  } else if (k === 'copy') saveCopy();
  else if (k === 'days') saveTable(b);
  else if (k === 'key') {
    if (setup.open) setup.close();
    askKey();
  } else if (k === 'disconnect') disconnect();
  else if (k === 'pickup') openSetup('pickup');
  else if (k === 'give') give(b);
  else if (k === 'swing') askSwing();
  else if (k === 'swing-add') addSwing();
  else if (k === 'wipe') {
    if (b.dataset.sure) {
      b.disabled = true;
      S.set.sync = null;
      S.set.wiped = Date.now();
      keep();
      try {
        await wipe();
      } catch (er) {
        /* local copy is gone either way */
      }
      setup.close();
      render();
    } else {
      b.dataset.sure = 1;
      b.textContent = 'Tap again to delete it everywhere';
    }
  }
});
$('#menu').addEventListener('click', e => {
  if (e.target.id === 'menu') e.target.close();
});

/* ===== start up ===== */
let booted;
(async () => {
  const [set, data, tk, hist, photo, swing, live, view] = await Promise.all(
    ['settings', 'data', 'ticks', 'hist', 'photo', 'swing', 'live', 'view'].map(k => disk.get(k)),
  );
  if (set) S.set = { ...BLANK, ...set };
  if (data) S.data = data;
  S.ticks = tk || {};
  S.hist = hist || [];
  S.swing = swing || null;
  S.live = live || null;
  S.view = view || {};
  if (photo) ownPhoto = URL.createObjectURL(photo);
  const hot = window.claude?.hot?.data;
  if (hot?.sess) S.sess = hot.sess;
  const t = location.hash.slice(1);
  if (TAB[t]) S.tab = t;
  applyLook();
  if (hot?.sample && !S.data) await openSample();
  else render();
  window.claude?.hot?.snapshot?.(() => ({ sample: S.sample, sess: S.sess }));
  booted = cloud.boot();
  if (!(await booted)) {
    if (S.data) return S.cloudNote && render(false);
    if (!(await findPublic())) return drawStart();
    showPublic();
    return addNew();
  }
  let first = true;
  const answered = new Promise(ok => {
    cloud.doc('settings').onSnapshot(
      sn => {
        const r = sn.data();
        if (sn.exists && r.at > S.set.at) {
          S.set = { ...BLANK, ...JSON.parse(JSON.stringify(r)), ...(cloud.own && { sync: true }) };
          disk.set('settings', S.set);
          if (mine() && S.set.wiped > (S.data.at || 0)) forget().then(() => render());
          if (setup.open) drawSetup();
          applyLook();
          if (S.data) redo();
        } else if (first && !sn.metadata.fromCache && S.set.at > (r?.at || 0)) cloud.save('settings', S.set);
        if (!sn.metadata.fromCache) {
          first = false;
          ok();
        }
      },
      () => ok(),
    );
    setTimeout(ok, 8000);
  });
  cloud.doc('swing').onSnapshot(
    sn => {
      const r = sn.data();
      if (!r || r.at <= (S.swing?.at || 0)) return;
      setSwing(JSON.parse(r.s), r.at);
      if (mine() && !load.open) redo();
    },
    () => {},
  );
  if (cloud.own)
    for (const n of LIVE)
      cloud.doc(n).onSnapshot(
        sn => {
          const r = sn.data();
          if (!r || r.at === S.live?.[n]?.at) return;
          S.live = { ...S.live, [n]: r };
          disk.set('live', S.live);
          _D = null;
          if (mine() && !load.open) redo();
        },
        () => {},
      );
  const mk = isoOf(nowDay()).slice(0, 7);
  cloud.doc('ticks-' + mk).onSnapshot(
    sn => {
      const r = sn.data();
      if (!r) return;
      const was = JSON.stringify(S.ticks[mk]);
      S.ticks[mk] = { ...(S.ticks[mk] || {}), ...JSON.parse(JSON.stringify(r)) };
      if (JSON.stringify(S.ticks[mk]) !== was) {
        disk.set('ticks', S.ticks);
        if (mine() && S.tab === 'today' && !setup.open) render(false);
      }
    },
    () => {},
  );
  await answered;
  try {
    const m = (await cloud.doc('summary').get()).data();
    if (m && !S.sample && (!S.data || m.at > (S.data.at || 0))) {
      if (await pullSummary()) render();
      else if (!S.data) drawStart();
    } else {
      if (!S.data) drawStart();
      if (S.set.sync && mine() && (!m || m.at < S.data.at)) share();
    }
    if (S.set.sync && S.swing && ((await cloud.doc('swing').get()).data()?.at || 0) < S.swing.at) cloud.save('swing', packed());
  } catch (e) {
    if (!S.data) drawStart();
  }
})();
