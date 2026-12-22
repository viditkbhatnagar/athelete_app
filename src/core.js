'use strict';
/* ===== words, numbers, dates ===== */
const DAYMS = 864e5,
  MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
  DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const $ = (s, r = document) => r.querySelector(s),
  $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const h = (tag, cls, html) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html != null) e.innerHTML = html;
  return e;
};
const clamp = (v, a, b) => Math.min(b, Math.max(a, v)),
  sum = a => a.reduce((x, y) => x + y, 0),
  avg = a => (a.length ? sum(a) / a.length : null),
  pad = n => String(n).padStart(2, '0');
const dn = iso => Math.round(Date.parse(iso + 'T00:00:00Z') / DAYMS),
  isoOf = n => new Date(n * DAYMS).toISOString().slice(0, 10),
  ut = n => new Date(n * DAYMS);
const dShort = n => `${ut(n).getUTCDate()} ${MON[ut(n).getUTCMonth()]}`,
  dDay = n => `${DOW[ut(n).getUTCDay()]} ${dShort(n)}`,
  dFull = n => `${dDay(n)} ${ut(n).getUTCFullYear()}`,
  dowM = n => (ut(n).getUTCDay() + 6) % 7;
const nowDay = () => {
  const d = new Date();
  return Math.floor((d - d.getTimezoneOffset() * 6e4) / DAYMS);
};
const int = v => (Math.round(v) || 0).toLocaleString(),
  one = v => (Math.round(v * 10) / 10).toFixed(1),
  two = v => (Math.round(v * 100) / 100).toFixed(2);
const hm = m => {
  m = Math.round(m);
  const a = Math.floor(m / 60),
    b = m % 60;
  return a ? (b ? `${a} h ${b} min` : `${a} h`) : `${b} min`;
};
const hShort = m => (m < 60 ? `${Math.round(m)} min` : m < 6000 ? `${one(m / 60)} h` : `${int(m / 60)} h`);
const clock = m => {
  m = ((Math.round(m) % 1440) + 1440) % 1440;
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
};
const mmss = s => {
  s = Math.round(s);
  const a = Math.floor(s / 3600),
    b = Math.floor((s % 3600) / 60),
    c = s % 60;
  return a ? `${a}:${pad(b)}:${pad(c)}` : `${b}:${pad(c)}`;
};
const plural = (n, w, ws) => `${int(n)} ${n === 1 ? w : ws || w + 's'}`,
  signed = (v, f = int) => (v > 0 ? '+' : v < 0 ? '−' : '') + f(Math.abs(v));
const secsOf = t => {
  const p = String(t || '')
    .trim()
    .split(':')
    .map(Number);
  if (!p.length || p.some(isNaN)) return null;
  return p.length === 3
    ? p[0] * 3600 + p[1] * 60 + p[2]
    : p.length === 2
      ? p[0] < 10 && p[1] < 60
        ? p[0] * 3600 + p[1] * 60
        : p[0] * 60 + p[1]
      : p[0]
        ? p[0] * 60
        : null;
};

/* ===== icons: one line style ===== */
const IC = {
  today:
    '<circle cx="12" cy="12" r="4.4"/><path d="M12 3.2V2M12 22v-1.2M3.2 12H2M22 12h-1.2M5.8 5.8 5 5M19 19l-.8-.8M18.2 5.8 19 5M5 19l.8-.8"/>',
  health:
    '<path d="M12 20.4S4.4 15.8 2.8 11.2C1.6 7.8 3.8 4.8 7 4.8c2.100 0 3.800 1.200 5 3.100 1.200-1.900 2.900-3.100 5-3.100 3.200 0 5.400 3 4.200 6.400C19.600 15.800 12 20.400 12 20.400Z"/>',
  workouts: '<path d="M3 9.500v5M6.200 6.800v10.400M17.800 6.800v10.400M21 9.500v5M6.200 12h11.600"/>',
  session: '<path d="M3 16.500 7.500 10l3.700 3.400L15.500 6l5.500 6.500M3 21h18"/>',
  calendar: '<rect x="3.500" y="5" width="17" height="15.500" rx="3"/><path d="M3.500 10h17M8 3v4M16 3v4"/>',
  races: '<path d="M5 21.500V4M5 4.800c4.500-2.400 7.500 2.200 14 0v9.400c-6.500 2.200-9.500-2.400-14 0"/>',
  year: '<rect x="3.500" y="3.500" width="4.600" height="4.600" rx="1.300"/><rect x="9.700" y="3.500" width="4.600" height="4.600" rx="1.300"/><rect x="15.900" y="3.500" width="4.600" height="4.600" rx="1.300"/><rect x="3.500" y="9.700" width="4.600" height="4.600" rx="1.300"/><rect x="9.700" y="9.700" width="4.600" height="4.600" rx="1.300"/><rect x="15.900" y="9.700" width="4.600" height="4.600" rx="1.300"/><rect x="3.500" y="15.900" width="4.600" height="4.600" rx="1.300"/><rect x="9.700" y="15.900" width="4.600" height="4.600" rx="1.300"/>',
  food: '<path d="M3.500 11.500h17a8.500 8.500 0 0 1-17 0ZM9 8c0-1.800 1.400-1.800 1.400-3.600M13.600 8c0-1.800 1.400-1.800 1.400-3.600M8 21h8"/>',
  memory:
    '<circle cx="6" cy="7" r="2.200"/><circle cx="17.500" cy="5.500" r="2.200"/><circle cx="18" cy="16.500" r="2.200"/><circle cx="7.500" cy="18.500" r="2.200"/><circle cx="12" cy="12" r="2.200"/><path d="m7.700 8.500 2.700 2.200M15.900 7l-2.500 3.300M16 15.300l-2.300-1.900M8.700 16.700l2.100-2.900"/>',
  sources:
    '<rect x="6.500" y="6" width="11" height="12" rx="3.500"/><path d="M9 6l.7-3.500h4.600L15 6M9 18l.7 3.500h4.600L15 18M12 9.500V12l1.600 1.200"/>',
  setup:
    '<path d="M4 7.500h8.500M18.500 7.500H20M4 16.500h1.500M11.500 16.500H20"/><circle cx="15.500" cy="7.500" r="2.500"/><circle cx="8.500" cy="16.500" r="2.500"/>',
  update: '<path d="M12 15.500V4M7.500 8.500 12 4l4.500 4.500M4 16v2.500A2.500 2.500 0 0 0 6.500 21h11a2.500 2.500 0 0 0 2.500-2.500V16"/>',
  more: '<circle cx="5" cy="12" r="1.300"/><circle cx="12" cy="12" r="1.300"/><circle cx="19" cy="12" r="1.300"/>',
  table: '<rect x="3.500" y="5" width="17" height="14" rx="2.500"/><path d="M3.500 10h17M3.500 14.500h17M10 10v9"/>',
  x: '<path d="m6 6 12 12M18 6 6 18"/>',
  up: '<path d="m6 14.500 6-6 6 6"/>',
  down: '<path d="m6 9.500 6 6 6-6"/>',
  play: '<path d="M8 5.500v13l10.500-6.500z" fill="currentColor"/>',
  left: '<path d="m14.500 6-6 6 6 6"/>',
  right: '<path d="m9.500 6 6 6-6 6"/>',
  copy: '<rect x="8.500" y="8.500" width="12" height="12" rx="3"/><path d="M15.500 8.500V6a2.500 2.500 0 0 0-2.500-2.500H6A2.500 2.500 0 0 0 3.500 6v7A2.500 2.500 0 0 0 6 15.500h2.500"/>',
  run: '<path d="M3 17.500c0-3.300.4-6.300 1-8.500 1.200 1.600 2.700 2 4.200 1.300l1.800-.8c1.500 3 4.300 4.600 7.800 5.300 2.100.4 3.200 1.200 3.200 2.700v.5H3v-.5ZM11.500 11.800l1.500-1.100M13.600 13.200l1.300-1.200"/>',
  bike: '<circle cx="5.800" cy="16" r="3.600"/><circle cx="18.200" cy="16" r="3.600"/><path d="m5.800 16 3.700-7h5.200l3.500 7M9.500 9l3.300 7h-7M8 9h2.800M14.700 9l-.7-3h2.500"/>',
  swim: '<path d="M2.500 9.500c2.400 0 2.400-1.700 4.800-1.700s2.400 1.700 4.700 1.700 2.400-1.700 4.800-1.700 2.400 1.700 4.700 1.700M2.500 15.500c2.400 0 2.400-1.700 4.800-1.700s2.400 1.700 4.700 1.700 2.400-1.700 4.800-1.700 2.400 1.700 4.700 1.700"/>',
  lift: '<path d="M3 9.500v5M6.200 6.800v10.400M17.800 6.800v10.400M21 9.500v5M6.200 12h11.600"/>',
  walk: '<circle cx="12.800" cy="4.300" r="1.800"/><path d="m12.500 8.200-1.300 5.300 3.300 3.200 1 4.300M11.200 13.500l-1.500 4-2.700 3.300M12.500 8.200 9 10l-1 3M12.500 8.200l2.700 3.300 2.800.8"/>',
  tennis: '<circle cx="12" cy="12" r="9"/><path d="M5.640 5.640a9 9 0 0 1 0 12.720M18.360 5.640a9 9 0 0 0 0 12.720"/>',
  other: '<path d="M2.500 12h4l2.800-6.500 4.400 13L16.500 12h5"/>',
  watch: '<rect x="6.500" y="6" width="11" height="12" rx="3.500"/><path d="M9 6l.7-3.500h4.600L15 6M9 18l.7 3.500h4.600L15 18"/>',
  phone: '<rect x="7" y="2.500" width="10" height="19" rx="2.800"/><path d="M11 18.500h2"/>',
  app: '<rect x="4" y="4" width="16" height="16" rx="4.500"/><path d="M8.500 12h7M12 8.500v7"/>',
};
const ic = k => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${IC[k] || IC.other}</svg>`;

/* ===== sports ===== */
const SPORT = {
  Running: ['Run', 'run'],
  Walking: ['Walk', 'walk'],
  Hiking: ['Hike', 'walk'],
  Cycling: ['Ride', 'bike'],
  HandCycling: ['Hand cycle', 'bike'],
  Swimming: ['Swim', 'swim'],
  Tennis: ['Tennis', 'tennis'],
  TraditionalStrengthTraining: ['Strength', 'lift'],
  FunctionalStrengthTraining: ['Functional strength', 'lift'],
  CoreTraining: ['Core', 'lift'],
  HighIntensityIntervalTraining: ['HIIT', 'other'],
  Soccer: ['Football', 'other'],
  TableTennis: ['Table tennis', 'other'],
  Flexibility: ['Stretching', 'other'],
  MindAndBody: ['Mind and body', 'other'],
  StairClimbing: ['Stairs', 'other'],
  SwimBikeRun: ['Triathlon', 'other'],
  MixedCardio: ['Mixed cardio', 'other'],
  CardioDance: ['Dance', 'other'],
  SocialDance: ['Dance', 'other'],
};
const GROUP = { run: 'Running', bike: 'Cycling', swim: 'Swimming', tennis: 'Tennis', lift: 'Strength', walk: 'Walking', other: 'Other' };
/* sports where distance leads. Metres covered on a tennis court are worth showing, but they have no pace */
const travels = s => !!s.km && /^(run|bike|swim|walk)$/.test(s.g);
const groupOf = ty => (SPORT[ty] || [0, 'other'])[1];
const sportName = (ty, indoor) => {
  const n = (SPORT[ty] || [ty.replace(/([a-z])([A-Z])/g, (m, a, b) => a + ' ' + b.toLowerCase()) || 'Workout'])[0];
  return indoor && ty === 'Running' ? 'Treadmill run' : indoor && ty === 'Cycling' ? 'Indoor ride' : n;
};

/* ===== choices the person makes; health numbers are never in here ===== */
const TABS = [
  ['today', 'Today'],
  ['health', 'Health'],
  ['tennis', 'Tennis'],
  ['workouts', 'Workouts'],
  ['session', 'Workout analyzer'],
  ['calendar', 'Plan calendar'],
  ['races', 'Race plan'],
  ['year', 'Year in review'],
  ['food', 'Nutrition'],
  ['memory', 'Coach’s memory'],
  ['sources', 'Wearables'],
];
const TAB = Object.fromEntries(TABS);
const LOOKS = {
  glass: ['Glass', 1],
  color: ['Color', 1],
  calm: ['Calm', 0],
  editorial: ['Editorial', 0],
  night: ['Night', 1],
  kinetic: ['Kinetic', 0],
};
const ACC = {
  blue: ['Blue', '#2E6BFF', '#6B93FF'],
  ocean: ['Ocean', '#0091A8', '#22C3D6'],
  alpine: ['Alpine', '#1F4FB8', '#5B8CFF'],
  forest: ['Forest', '#22893A', '#3DBE5A'],
  sunrise: ['Sunrise', '#E2462B', '#FF6A45'],
  berry: ['Berry', '#B5267E', '#F04DA6'],
  earth: ['Earth', '#A8521F', '#E07A3C'],
  mono: ['Mono', '#161616', '#F2F2F2'],
  bold: ['Bold', '#E0201B', '#FF3B30'],
};
const PICS = {
  valley: ['Mountains', 'Aniket Deole', 'https://unsplash.com/photos/M6XC789HLe8'],
  pier: ['By the water', 'Paul Carmona', 'https://unsplash.com/photos/ces8_Bo7bhQ'],
  peak: ['Night peak', 'Ian Beckley', 'https://www.pexels.com/photo/photo-of-snow-capped-mountain-during-evening-2440024/'],
  ocean: ['Ocean', 'Nattu Adnan', 'https://unsplash.com/photos/Ai2TRdvI6gM'],
  city: ['City', 'Viktor Forgacs', 'https://unsplash.com/photos/q8XSCZYh6D8'],
};
const BLANK = {
  v: 1,
  at: 0,
  name: '',
  look: 'glass',
  acc: 'blue',
  photo: 'valley',
  order: TABS.map(t => t[0]),
  off: [],
  unit: 'km',
  kg: 'kg',
  sleepH: 7,
  weekMin: 0,
  hrMax: 0,
  hrRest: 0,
  big: '',
  goals: [],
  races: [],
  week: {},
  weekAt: 0,
  checks: [],
  food: { protein: 0, carbs: 0, fat: 0, kcal: 0 },
  notes: [],
  sync: null,
  wiped: 0,
  fill: null, // {from, to, lo, hi, skip}: every day between these dates counts as a tennis day
  game: null, // {hand, ground, mix, kmh}: how his shots divide up and how fast they are, for the replay
  open: true, // tennis that arrives by itself also goes on the public page
  skip: false,
};
/* shown only beside the made-up sample athlete */
const DEMO = {
  name: 'Sample',
  big: 'Finish a half marathon under 1:50',
  goals: ['Train five days most weeks', 'Sleep seven hours on weeknights', 'Two strength sessions a week'],
  checks: ['Training done', 'Protein target', '8,000 steps', 'Mobility 10 min', 'Lights out by 23:00'],
  weekMin: 300,
  food: { protein: 130, carbs: 240, fat: 70, kcal: 2200 },
  notes: ['Left calf gets tight after hills', 'Long runs feel best before 7 am'],
  week: {
    0: ['Easy run', 40],
    1: ['Strength', 55],
    2: ['Intervals', 50],
    3: ['Tennis', 85],
    4: ['Strength', 55],
    5: ['Long run', 85],
    6: ['Easy ride', 75],
  },
};
const S = {
  data: null,
  sample: false,
  pub: null, // set while the page shows the tennis its owner made public
  set: { ...BLANK },
  own: null,
  ticks: {},
  hist: [],
  swing: null,
  live: null, // what arrived since the export, on a site with its own store
  view: {}, // the filters chosen on each screen, on this device
  tab: 'today',
  sess: null,
  month: null,
  year: null,
  busy: null,
  cloudNote: '',
};
const mine = () => !!S.data && !S.sample && !S.pub;
function eff() {
  // what the screens use: your choices, with the demo ones filled in only in sample mode
  if (!S.sample) return S.set;
  const t = nowDay(),
    e = { ...S.set };
  for (const k in DEMO) {
    const v = S.set[k];
    if (!v || (Array.isArray(v) && !v.length) || (typeof v === 'object' && !Array.isArray(v) && !Object.values(v).some(Boolean)))
      e[k] = DEMO[k];
  }
  if (!e.races.length)
    e.races = [
      { id: 'd1', name: 'Winter 10K', date: isoOf(t + 40 - dowM(t + 40) + 6), sport: 'run', km: 10, goal: '50:00' },
      { id: 'd2', name: 'Spring half marathon', date: isoOf(t + 96 - dowM(t + 96) + 6), sport: 'run', km: 21.1, goal: '1:49:00' },
    ];
  e.weekAt = e.weekAt || t - 60;
  return e;
}

/* ===== saved in this browser ===== */
const mem = {},
  disk = {
    open() {
      return (
        this.p ||
        (this.p = new Promise(ok => {
          try {
            const r = indexedDB.open('dash2027', 1);
            r.onupgradeneeded = () => r.result.createObjectStore('kv');
            r.onsuccess = () => ok(r.result);
            r.onerror = r.onblocked = () => ok(null);
            setTimeout(() => ok(null), 4000);
          } catch (e) {
            ok(null);
          }
        }))
      );
    },
    async run(mode, f) {
      const db = await this.open();
      if (!db) return undefined;
      return new Promise(ok => {
        try {
          const q = f(db.transaction('kv', mode).objectStore('kv'));
          q.onsuccess = () => ok(q.result);
          q.onerror = () => ok(undefined);
        } catch (e) {
          ok(undefined);
        }
      });
    },
    async get(k) {
      const v = await this.run('readonly', s => s.get(k));
      return v === undefined ? mem[k] : v;
    },
    set(k, v) {
      mem[k] = v;
      return this.run('readwrite', s => s.put(v, k));
    },
    del(k) {
      delete mem[k];
      return this.run('readwrite', s => s.delete(k));
    },
  };
/* ===== saved in the person's own private corner of this page's storage: data/users/<their id>/… =====
   On a site of its own, the same documents live in that site's private store instead; see pickup.js. */
const wait = ms => new Promise(r => setTimeout(r, ms));
const cloud = {
  db: null,
  uid: null,
  own: false,
  state: 'wait',
  q: {},
  async boot() {
    try {
      if (!window.claude?.use) {
        this.db = await openOwn();
        if (!this.db) throw 0;
        this.uid = 'me';
        this.own = S.set.sync = true;
        this.state = 'on';
        return true;
      }
      const [db, user] = await Promise.race([Promise.all([claude.use('db'), claude.use('user')]), wait(12000).then(() => [])]);
      const id = db && user && (await user.id());
      if (!id) throw 0;
      this.db = db;
      this.uid = id;
      this.state = 'on';
    } catch (e) {
      this.state = 'off';
    }
    return this.state === 'on';
  },
  doc(n) {
    return this.db.doc(`data/users/${this.uid}/${n}`);
  },
  async put(n, v) {
    try {
      await this.doc(n).set(v);
    } catch (e) {
      if (e?.code !== 'unavailable') throw e;
      await wait(400 + Math.random() * 700);
      await this.doc(n).set(v);
    }
  },
  save(n, v) {
    // one write at a time per document; the newest value wins
    if (this.state !== 'on') return;
    const q = this.q[n] || (this.q[n] = {});
    q.next = JSON.parse(JSON.stringify(v));
    if (q.busy) return;
    q.busy = (async () => {
      await wait(600);
      while (q.next) {
        const x = q.next;
        q.next = null;
        try {
          await this.put(n, x);
        } catch (e) {
          S.cloudNote = `Your last change is saved on this device but did not reach your ${this.own ? 'private store' : 'Claude account'}.`;
        }
      }
      q.busy = null;
    })();
  },
};
function keep() {
  S.set.at = Date.now();
  disk.set('settings', S.set);
  cloud.save('settings', S.set);
}
const PART = () => (cloud.own ? 3e6 : 150000); // the most text one document can hold
async function pushSummary() {
  if (cloud.state !== 'on' || !mine()) return;
  const t = JSON.stringify(S.data),
    gen = Date.now().toString(36),
    size = PART(),
    n = Math.ceil(t.length / size),
    was = (await cloud.doc('summary').get()).data();
  for (let i = 0; i < n; i++) await cloud.put(`part-${gen}-${i}`, { s: t.slice(i * size, (i + 1) * size) });
  await cloud.put('summary', { at: S.data.at, gen, parts: n, pulled: S.data.pulled, end: S.data.end });
  await cloud.put('brief', { at: Date.now(), text: brief(D()) });
  await cloud.put('hist', { list: S.hist });
  if (S.swing) await cloud.put('swing', packed());
  if (was?.gen) for (let i = 0; i < was.parts; i++) await cloud.doc(`part-${was.gen}-${i}`).delete();
}
/* shot counts copied from SwingVision: one text field, since a stored document can't hold a list of lists */
const packed = () => ({ at: S.swing.at, s: JSON.stringify(S.swing.rows) });
function setSwing(rows, at = Date.now()) {
  S.swing = { at, rows };
  _D = null;
  disk.set('swing', S.swing);
}
async function pullSummary() {
  const m = (await cloud.doc('summary').get()).data();
  if (!m || (mine() && S.data.at >= m.at)) return false;
  const ps = [];
  for (let i = 0; i < m.parts; i++) {
    const p = (await cloud.doc(`part-${m.gen}-${i}`).get()).data();
    if (!p) return false;
    ps.push(p.s);
  }
  const d = JSON.parse(ps.join(''));
  S.hist = (await cloud.doc('hist').get()).data()?.list?.slice() || S.hist;
  S.data = d;
  S.sample = false;
  _D = null;
  disk.set('data', d);
  disk.set('hist', S.hist);
  return true;
}
/* deleting clears this device and the account; the note left in the settings tells every other device to clear its copy too */
async function forget() {
  for (const k of ['data', 'hist', 'swing', 'live']) await disk.del(k);
  S.data = null;
  S.swing = null;
  S.live = null;
  S.hist = [];
  _D = null;
}
async function wipe() {
  await forget();
  if (cloud.state === 'on') {
    const m = (await cloud.doc('summary').get()).data();
    for (const n of [
      'summary',
      'brief',
      'hist',
      'swing',
      ...(cloud.own ? LIVE : []),
      ...Array.from({ length: m?.parts || 0 }, (_, i) => `part-${m.gen}-${i}`),
    ])
      await cloud.doc(n).delete();
  }
}

/* ===== the sums ===== */
let _D = null;
const D = () =>
  _D ||
  (_D = mine()
    ? derive(withLive(S.data, liveOf()), S.set, S.swing?.rows, S.set.fill)
    : derive(S.data, eff(), S.sample ? S.data.swing : []));
const W_READY = { hrv: 0.35, asleep: 0.3, rhr: 0.2, load: 0.15 };
/* A recording left running: over four hours, with the heart near rest for most of it. Only the minutes with a raised heart rate
   count, meaning 30% of the way from resting to maximum. Returns null for a normal session. */
function trimmed(s, rest, max) {
  if (s.s < 4 * 3600 || !s.hb || !/^(run|swim|tennis|lift)$/.test(groupOf(s.ty))) return null;
  const line = Math.round(rest + (max - rest) * 0.3) - s.hb[0],
    hb = s.hb.map((x, k) => (k && k - 1 < line ? 0 : x)),
    active = sum(hb.slice(1));
  if (!active || active > s.s * 0.6) return null;
  const hr = Math.round(sum(hb.slice(1).map((x, k) => x * (hb[0] + k))) / active);
  return { ...s, s: Math.round(active), hr, hb, kcal: null, left: s.s / 60, line: line + s.hb[0] };
}
/* the part of a left-running heart rate curve worth drawing: everything before the first 45 quiet minutes */
function played(c, line) {
  const quiet = 2700 / c.step;
  let last = 0;
  for (let i = 0; i < c.hr.length && i - last < quiet; i++) if (c.hr[i] >= line) last = i;
  return { ...c, hr: c.hr.slice(0, last + 2), v: null, el: null };
}
const curveOf = (D, s) => {
  const c = D.d.curve[s.id];
  return c?.hr && s.left ? played(c, s.line) : c;
};
/* moves the first day back, so that tennis from before the first reading has a place too */
function startingOn(d, from) {
  const more = dn(d.start) - dn(from);
  if (!(more > 0)) return d;
  const blank = new Array(more).fill(null);
  return { ...d, start: from, col: Object.fromEntries(Object.entries(d.col).map(([k, c]) => [k, [...blank, ...c]])) };
}
function derive(own0, set, swing = [], fill = null) {
  const d = fill?.from ? startingOn(own0, fill.from) : own0,
    s0 = dn(d.start),
    n = dn(d.end) - s0 + 1,
    L = n - 1,
    D = { d, s0, n, L, set, began: dn(own0.start) };
  D.at = (k, i) => {
    const c = d.col[k];
    return c && i >= 0 && i < n ? c[i] : null;
  };
  D.has = k => !!d.col[k];
  D.last = (k, i = L, back = 9999) => {
    for (let j = i; j >= 0 && j >= i - back; j--) {
      const v = D.at(k, j);
      if (v != null) return { v, i: j };
    }
    return null;
  };
  D.mean = (k, a, b) => {
    let s = 0,
      c = 0;
    for (let j = Math.max(0, a); j <= Math.min(L, b); j++) {
      const v = D.at(k, j);
      if (v != null) {
        s += v;
        c++;
      }
    }
    return c ? { m: s / c, n: c } : null;
  };
  D.base = (k, i, w = 60) => {
    const a = [];
    for (let j = Math.max(0, i - w); j < i; j++) {
      const v = D.at(k, j);
      if (v != null) a.push(v);
    }
    if (a.length < 14) return null;
    const m = avg(a);
    return { m, sd: Math.sqrt(avg(a.map(x => (x - m) ** 2))), n: a.length };
  };
  D.roll = (k, w) =>
    Array.from({ length: n }, (_, i) => {
      const r = D.mean(k, i - w + 1, i);
      return r && r.n >= Math.ceil(w / 2.5) ? r.m : null;
    });
  /* heart rate limits: heart rate reserve, the method Apple Watch uses when zones are on automatic */
  const peaks = d.sessions
      .filter(s => s.mx && dn(s.d) - s0 > L - 365)
      .map(s => s.mx)
      .sort((a, b) => b - a),
    peak = peaks.length > 4 ? peaks[1] : peaks[0] || 0,
    byAge = d.age ? 220 - d.age : 0;
  D.hrMax = +set.hrMax || Math.max(byAge, peak);
  D.hrFrom = +set.hrMax
    ? 'the maximum you set'
    : byAge >= peak
      ? `220 minus your age (${d.age})`
      : 'the highest heart rate in your sessions this year';
  D.peak = peaks[0] || 0;
  D.rest = +set.hrRest || D.mean('rhr', L - 29, L)?.m || 60;
  D.lim = D.hrMax ? [0.6, 0.7, 0.8, 0.9].map(f => Math.round(D.rest + (D.hrMax - D.rest) * f)) : null;
  const zoneOf = b => D.lim.reduce((z, l) => z + (b >= l ? 1 : 0), 0);
  const once = new Map(); // summaries made before the reader caught this can still hold a session twice
  for (const s of d.sessions) if (!once.has(s.id) || (s.km && !once.get(s.id).km)) once.set(s.id, s);
  const own = [...once.values()],
    sv = joinSwing(own, swing);
  D.ses = [...own, ...sv.only]
    .map(s => (D.hrMax && trimmed(s, D.rest, D.hrMax)) || s)
    .map(s => {
      const o = { shots: sv.shots.get(s.id) ?? null, ...s, i: dn(s.d) - s0, g: groupOf(s.ty), nm: sportName(s.ty, s.in), min: s.s / 60 };
      if (D.lim && s.hb) {
        o.z = [0, 0, 0, 0, 0];
        for (let k = 1; k < s.hb.length; k++) o.z[zoneOf(s.hb[0] + k - 1)] += s.hb[k];
      }
      o.load = o.z && sum(o.z) > 60 ? sum(o.z.map((x, k) => (x / 60) * (k + 1))) : o.min * (s.hr && D.lim ? zoneOf(s.hr) + 1 : 1);
      return o;
    })
    .filter(s => s.i >= 0 && s.i <= L)
    .sort((a, b) => a.i - b.i || a.at - b.at);
  /* days filled in from Setup > Tennis history take their place among the others, marked est for the few sums that need to know */
  const made = fillGaps(onCourt(D), fill, day => D.at('ex', day - s0)).map(s => ({
    ...s,
    i: dn(s.d) - s0,
    load: s.min * (s.hr && D.lim ? zoneOf(s.hr) + 1 : 1),
  }));
  if (made.length) D.ses = [...D.ses, ...made.filter(s => s.i <= L)].sort((a, b) => a.i - b.i || a.at - b.at);
  D.byId = new Map(D.ses.map(s => [s.id, s]));
  D.mins = new Array(n).fill(0);
  D.load = new Array(n).fill(0);
  D.on = Array.from({ length: n }, () => []);
  for (const s of D.ses) {
    D.mins[s.i] += s.min;
    D.load[s.i] += s.load;
    D.on[s.i].push(s);
  }
  const first = avg(D.load.slice(0, 28)) || 0;
  let f = first,
    t = first;
  D.fit = [];
  D.fat = [];
  for (let i = 0; i < n; i++) {
    f += (D.load[i] - f) / 42;
    t += (D.load[i] - t) / 7;
    D.fit.push(f);
    D.fat.push(t);
  }
  D.week = i => {
    const a = i - dowM(s0 + i),
      v = Array.from({ length: 7 }, (_, k) => D.mins[a + k] || 0),
      p = Array.from({ length: 7 }, (_, k) => D.mins[a - 7 + k] || 0),
      k = i - a;
    return {
      a,
      v,
      k,
      tot: sum(v),
      prev: sum(p.slice(0, k + 1)),
      prevAll: sum(p),
      n: sum(Array.from({ length: k + 1 }, (_, j) => (D.on[a + j] || []).length)),
    };
  };
  /* readiness: four signals, each against this person's own usual */
  D.ready = i => {
    const P = [],
      dev = (k, name, inv, f) => {
        let j = i,
          v = D.at(k, j);
        if (v == null) v = D.at(k, --j);
        const b = D.base(k, j);
        if (v == null || !b) return;
        const z = ((v - b.m) / Math.max(b.sd, b.m * 0.04)) * (inv ? -1 : 1);
        P.push({ k, name, score: clamp(60 + z * 20, 0, 100), now: f(v), usual: 'usual ' + f(b.m), late: j < i });
      };
    dev('hrv', 'HRV', false, v => int(v) + ' ms');
    const sl = D.at('asleep', i),
      goal = (set.sleepH || 7) * 60;
    if (sl != null)
      P.push({
        k: 'asleep',
        name: 'Sleep',
        score: clamp(((sl / goal - 0.4) / 0.6) * 100, 0, 100),
        now: hm(sl),
        usual: 'target ' + hm(goal),
      });
    dev('rhr', 'Resting heart rate', true, v => int(v) + ' bpm');
    const wk = avg(D.load.slice(Math.max(0, i - 6), i + 1)),
      mo = i >= 27 ? avg(D.load.slice(i - 27, i + 1)) : 0;
    if (mo > 4) {
      const r = wk / mo;
      P.push({
        k: 'load',
        name: 'Training load',
        score: r < 0.8 ? 95 : r <= 1.3 ? 80 : clamp(80 - (r - 1.3) * 92, 8, 80),
        now: two(r) + '×',
        usual: 'your 4-week average',
      });
    }
    const w = sum(P.map(p => W_READY[p.k]));
    if (w < 0.5 || !P.some(p => p.k === 'hrv' || p.k === 'rhr')) return null;
    const score = Math.round(sum(P.map(p => p.score * W_READY[p.k])) / w);
    return {
      score,
      P,
      tone: score >= 70 ? 'good' : score >= 45 ? 'warn' : 'bad',
      tag: score >= 70 ? 'Ready' : score >= 45 ? 'Steady' : 'Go easy',
      say: score >= 70 ? 'You’re recovered.' : score >= 45 ? 'Recovery is on track.' : 'Take it easier today.',
    };
  };
  D.zones = (a, b) => {
    const z = [0, 0, 0, 0, 0];
    for (const s of D.ses) if (s.z && s.i >= a && s.i <= b) s.z.forEach((x, k) => (z[k] += x / 60));
    return z;
  };
  D.best = (k, from) => {
    let b = null;
    for (const s of D.ses) if (s.best?.[k] && s.i >= from && (!b || s.best[k] < b.t)) b = { t: s.best[k], s };
    return b;
  };
  D.day = i => dDay(s0 + i);
  D.when = i => {
    const n = nowDay() - s0 - i;
    return n === 0 ? 'today' : n === 1 ? 'yesterday' : dDay(s0 + i);
  };
  D.week7 = k => {
    const m = D.mean(k, L - 6, L),
      b = D.base(k, L - 6);
    if (!m || m.n < 3 || !b) return null;
    const z = (m.m - b.m) / Math.max(b.sd, b.m * 0.03);
    return { m: m.m, usual: b.m, pct: ((m.m - b.m) / b.m) * 100, st: z > 0.6 ? 1 : z < -0.6 ? -1 : 0 };
  }; // this week against the 60 days before it
  return D;
}
/* the numbers compared between two exports */
function marks(D) {
  const L = D.L,
    g = (k, w) => D.mean(k, L - w + 1, L)?.m ?? null;
  return {
    pulled: D.d.pulled,
    hrv: g('hrv', 7),
    rhr: g('rhr', 7),
    sleep: g('asleep', 7),
    steps: g('steps', 7),
    vo2: D.last('vo2')?.v ?? null,
    weight: D.last('weight')?.v ?? null,
    week: sum(D.mins.slice(-28)) / 4,
    fit: D.fit[L],
  };
}
function changes(a, b) {
  const R = [
    ['hrv', 'HRV, 7-day average', 5, v => one(v) + ' ms', 1],
    ['rhr', 'Resting heart rate, 7-day average', 2, v => one(v) + ' bpm', -1],
    ['sleep', 'Sleep, 7-night average', 22, hm, 1],
    ['steps', 'Steps, 7-day average', 1300, int, 1],
    ['vo2', 'VO₂ max', 0.8, one, 1],
    ['weight', 'Weight', 0.8, v => wt(v), 0],
    ['week', 'Training a week, last 4 weeks', 35, hm, 0],
    ['fit', 'Fitness (42-day load)', 6, int, 1],
  ];
  return R.filter(([k]) => a[k] != null && b[k] != null)
    .map(([k, name, unit, f, good]) => ({ name, d: b[k] - a[k], was: f(a[k]), now: f(b[k]), w: Math.abs(b[k] - a[k]) / unit, good }))
    .sort((x, y) => y.w - x.w)
    .slice(0, 3);
}
/* units the person chose */
const U = () => (eff().unit === 'mi' ? { k: 1 / 1.609344, n: 'mi', m: 1609.344 } : { k: 1, n: 'km', m: 1000 });
const wt = v => (eff().kg === 'lb' ? one(v * 2.20462) + ' lb' : one(v) + ' kg'),
  dist = km => {
    const u = U(),
      v = km * u.k;
    return (v >= 100 ? int(v) : v >= 10 ? one(v) : two(v)) + ' ' + u.n;
  };
const paceOf = (sec, km) => mmss(sec / (km * U().k)) + ' /' + U().n,
  speedOf = (sec, km) => one((km * U().k) / (sec / 3600)) + ' ' + U().n + '/h';
const effort = s =>
  travels(s) ? (s.g === 'bike' ? speedOf(s.s, s.km) : s.g === 'swim' ? mmss(s.s / (s.km * 10)) + ' /100 m' : paceOf(s.s, s.km)) : null;

/* a plain-text summary the person can hand to Claude */
function brief(D) {
  const L = D.L,
    E = D.set,
    r = D.ready(L),
    o = [],
    a = (k, x, y, f) => {
      const v = D.mean(k, x, y);
      return v ? f(v.m) : 'no data';
    },
    wk = (k, n) => sum(D.mins.slice(Math.max(0, L - n + 1), L + 1)) / (n / 7);
  o.push(`Training brief from my Apple Health export, data up to ${dFull(D.s0 + L)}.`);
  if (r)
    o.push(
      `Readiness ${r.score}/100 (this dashboard's own formula, not Apple's): ` +
        r.P.map(p => `${p.name} ${p.now} (${p.usual})`).join('; ') +
        '.',
    );
  o.push(
    `Last 7 days against the 28 before: HRV ${a('hrv', L - 6, L, one)} vs ${a('hrv', L - 34, L - 7, one)} ms (SDNN); resting heart rate ${a('rhr', L - 6, L, one)} vs ${a('rhr', L - 34, L - 7, one)}; sleep ${a('asleep', L - 6, L, hm)} vs ${a('asleep', L - 34, L - 7, hm)}; steps ${a('steps', L - 6, L, int)} vs ${a('steps', L - 34, L - 7, int)}; training ${hm(wk('', 7))} this week vs ${hm(sum(D.mins.slice(Math.max(0, L - 34), Math.max(0, L - 6))) / 4)} a week.`,
  );
  for (const [k, n, f] of [
    ['vo2', 'VO2 max', one],
    ['weight', 'Weight', wt],
  ]) {
    const v = D.last(k),
      p = v && D.last(k, L - 90);
    if (v) o.push(`${n} ${f(v.v)}${p ? ` (about 3 months earlier ${f(p.v)})` : ''}.`);
  }
  if (D.lim) {
    o.push(
      `Heart rate zones: 1 under ${D.lim[0]}, 2 ${D.lim[0]}-${D.lim[1] - 1}, 3 ${D.lim[1]}-${D.lim[2] - 1}, 4 ${D.lim[2]}-${D.lim[3] - 1}, 5 ${D.lim[3]}+ (max ${D.hrMax} from ${D.hrFrom}).`,
    );
    o.push(
      'Minutes in zones 1-5, last 28 days: ' +
        D.zones(L - 27, L)
          .map(int)
          .join(' / ') +
        '.',
    );
  }
  o.push(
    'Weekly training minutes, oldest first: ' +
      Array.from({ length: 8 }, (_, k) => {
        const w = D.week(Math.max(0, L - (7 - k) * 7));
        return int(w.tot);
      }).join(', ') +
      ' (last one is the current week).',
  );
  const court = D.ses.filter(s => s.g === 'tennis' && s.i > L - 365),
    counted = court.filter(s => s.shots);
  if (court.length)
    o.push(
      `Tennis in the past year: ${court.length} sessions, ${hm(sum(court.map(s => s.min)))}${counted.length ? `, ${int(sum(counted.map(s => s.shots)))} shots counted by SwingVision in ${counted.length} of them` : ''}.`,
    );
  o.push('Latest sessions:');
  for (const s of D.ses.slice(-14))
    o.push(
      `- ${D.day(s.i)}: ${s.nm}, ${hm(s.min)}${s.km ? `, ${dist(s.km)}` : ''}${travels(s) ? `, ${effort(s)}` : ''}${s.hr ? `, average heart rate ${s.hr}, peak ${s.mx}` : ''}${s.shots ? `, ${s.shots} shots` : ''}${s.ef ? `, effort ${s.ef}/10` : ''}`,
    );
  for (const [k, n] of [
    [1, '1 km'],
    [5, '5 km'],
    [10, '10 km'],
    ['hm', 'half marathon'],
  ]) {
    const b = D.best(k, L - 365);
    if (b) o.push(`Fastest ${n} inside a run in the past year: ${mmss(b.t)} on ${D.day(b.s.i)}.`);
  }
  if (E.big) o.push('What would make 2027 a great year: ' + E.big + '.');
  if (E.goals.length) o.push('Goals: ' + E.goals.join('; ') + '.');
  if (E.races.length)
    o.push(
      'Races: ' +
        E.races.map(x => `${x.name} on ${x.date}${x.km ? ', ' + dist(x.km) : ''}${x.goal ? ', goal ' + x.goal : ''}`).join('; ') +
        '.',
    );
  if (E.notes.length) o.push('Notes: ' + E.notes.join('; ') + '.');
  return o.join('\n');
}
