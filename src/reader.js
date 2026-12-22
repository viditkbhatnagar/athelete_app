/* The Apple Health reader. It runs in a background worker, turns export.zip into one small summary object,
   and never touches the network. Input: a File (export.zip or export.xml). Output: the DATA object the page draws. */
'use strict';
const Q = 'HKQuantityTypeIdentifier',
  C = 'HKCategoryTypeIdentifier';
const BUCKET = 300; // seconds: steps and distance are de-duplicated in 5-minute slots
const KEEP_STREAMS = 90; // sessions that keep their full heart rate and pace curves
const KEEP_NIGHTS = 45; // nights that keep their stage-by-stage chart

/* ---------- dates: "2026-12-22 07:12:11 +0530" ---------- */
let S_t = 0,
  S_abs = 0; // last stamp read: epoch seconds, and local wall-clock seconds since 1970
const monthStart = new Map();
function civil(y, m, d) {
  const k = y * 16 + m;
  let b = monthStart.get(k);
  if (b === undefined) {
    b = Date.UTC(y, m - 1, 1) / 864e5;
    monthStart.set(k, b);
  }
  return b + d - 1;
}
function stamp(s) {
  if (!s) return false;
  const c = s.charCodeAt.bind(s);
  if (s.length >= 25 && c(4) === 45 && c(13) === 58 && c(16) === 58 && (c(20) === 43 || c(20) === 45)) {
    const y = (c(0) - 48) * 1000 + (c(1) - 48) * 100 + (c(2) - 48) * 10 + c(3) - 48,
      mo = (c(5) - 48) * 10 + c(6) - 48,
      d = (c(8) - 48) * 10 + c(9) - 48;
    const sec = ((c(11) - 48) * 10 + c(12) - 48) * 3600 + ((c(14) - 48) * 10 + c(15) - 48) * 60 + (c(17) - 48) * 10 + c(18) - 48;
    const off = (c(20) === 45 ? -1 : 1) * (((c(21) - 48) * 10 + c(22) - 48) * 3600 + ((c(23) - 48) * 10 + c(24) - 48) * 60);
    S_abs = civil(y, mo, d) * 86400 + sec;
    S_t = S_abs - off;
    return S_abs === S_abs && y > 1900;
  }
  // some 12-hour phone settings let AM/PM into the file
  const m = /^(\d{4})-(\d\d)-(\d\d)[ T](\d{1,2}):(\d\d):(\d\d)\s*([AaPp])?[.\s]?[Mm]?\.?\s*([+-])(\d\d):?(\d\d)/.exec(s);
  if (!m) return false;
  let h = +m[4];
  if (m[7]) h = (h % 12) + (/p/i.test(m[7]) ? 12 : 0);
  S_abs = civil(+m[1], +m[2], +m[3]) * 86400 + h * 3600 + m[5] * 60 + +m[6];
  S_t = S_abs - (m[8] === '-' ? -1 : 1) * (m[9] * 3600 + m[10] * 60);
  return true;
}
/* Apple writes every time in the phone's zone on export day. Sleep and workouts also carry the zone they happened in, so a night
   in another country keeps its own bedtime. Returns that zone's offset from UTC, in seconds. */
const zones = new Map();
function zoneOffset(zone, t) {
  let z = zones.get(zone);
  if (z === undefined) {
    try {
      z = {
        f: new Intl.DateTimeFormat('en-US', {
          timeZone: zone,
          hourCycle: 'h23',
          year: 'numeric',
          month: 'numeric',
          day: 'numeric',
          hour: 'numeric',
          minute: 'numeric',
        }),
        m: new Map(),
      };
    } catch (e) {
      z = null;
    }
    zones.set(zone, z);
  }
  if (!z) return null;
  const k = Math.floor(t / 43200);
  let o = z.m.get(k);
  if (o === undefined) {
    const p = {};
    for (const x of z.f.formatToParts(new Date(k * 43200e3))) p[x.type] = +x.value;
    o = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) / 1000 - k * 43200;
    z.m.set(k, o);
  }
  return o;
}
const isoDay = n => new Date(n * 864e5).toISOString().slice(0, 10);

/* ---------- small tools ---------- */
function attr(tag, name) {
  const k = ' ' + name + '="',
    i = tag.indexOf(k);
  if (i < 0) return null;
  const a = i + k.length,
    b = tag.indexOf('"', a);
  return b < 0 ? null : tag.slice(a, b);
}
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const plain = s =>
  s
    .replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e) =>
      e[0] === '#' ? String.fromCodePoint(/x/i.test(e[1]) ? parseInt(e.slice(2), 16) : +e.slice(1)) : (ENT[e] ?? m),
    )
    .replace(/\u00a0/g, ' ');
class Vec {
  // a growable typed array
  constructor(T, n = 1 << 14) {
    this.T = T;
    this.a = new T(n);
    this.n = 0;
  }
  push(v) {
    if (this.n === this.a.length) {
      const b = new this.T(this.n * 2);
      b.set(this.a);
      this.a = b;
    }
    this.a[this.n++] = v;
  }
}
const r0 = v => (v == null || !isFinite(v) ? null : Math.round(v)),
  r1 = v => (v == null || !isFinite(v) ? null : Math.round(v * 10) / 10),
  r2 = v => (v == null || !isFinite(v) ? null : Math.round(v * 100) / 100);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const KM = { km: 1, m: 0.001, mi: 1.609344, yd: 0.0009144, ft: 0.0003048 },
  KG = { kg: 1, lb: 0.45359237, g: 0.001, st: 6.35029318 };
const KCAL = { kcal: 1, Cal: 1, kJ: 0.239006, cal: 0.001, J: 0.000239006 };

/* ---------- unzip, streaming, without loading the file ---------- */
async function zipEntries(file) {
  const tailLen = Math.min(file.size, 66000),
    base = file.size - tailLen,
    dv = new DataView(await file.slice(base).arrayBuffer());
  let e = tailLen - 22;
  while (e >= 0 && dv.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error('not-zip');
  let count = dv.getUint16(e + 10, true),
    size = dv.getUint32(e + 12, true),
    off = dv.getUint32(e + 16, true);
  if ((count === 0xffff || size === 0xffffffff || off === 0xffffffff) && e >= 20 && dv.getUint32(e - 20, true) === 0x07064b50) {
    const at = Number(dv.getBigUint64(e - 12, true)),
      z = new DataView(await file.slice(at, at + 56).arrayBuffer());
    count = Number(z.getBigUint64(32, true));
    size = Number(z.getBigUint64(40, true));
    off = Number(z.getBigUint64(48, true));
  }
  const buf = await file.slice(off, off + size).arrayBuffer(),
    d = new DataView(buf),
    td = new TextDecoder(),
    out = [];
  for (let p = 0, i = 0; i < count && p + 46 <= size && d.getUint32(p, true) === 0x02014b50; i++) {
    const nl = d.getUint16(p + 28, true),
      xl = d.getUint16(p + 30, true),
      cl = d.getUint16(p + 32, true);
    const en = {
      name: td.decode(new Uint8Array(buf, p + 46, nl)),
      method: d.getUint16(p + 10, true),
      csize: d.getUint32(p + 20, true),
      usize: d.getUint32(p + 24, true),
      at: d.getUint32(p + 42, true),
    };
    for (let x = p + 46 + nl, xe = x + xl; x + 4 <= xe;) {
      // sizes over 4 GB sit in the zip64 extra field
      const id = d.getUint16(x, true),
        len = d.getUint16(x + 2, true);
      let v = x + 4;
      if (id === 1) {
        for (const k of ['usize', 'csize', 'at'])
          if (en[k] === 0xffffffff && v + 8 <= x + 4 + len) {
            en[k] = Number(d.getBigUint64(v, true));
            v += 8;
          }
      }
      x += 4 + len;
    }
    out.push(en);
    p += 46 + nl + xl + cl;
  }
  return out;
}
async function entryStream(file, en) {
  const h = new DataView(await file.slice(en.at, en.at + 30).arrayBuffer()),
    a = en.at + 30 + h.getUint16(26, true) + h.getUint16(28, true);
  const raw = file.slice(a, a + en.csize).stream();
  return en.method === 8 ? raw.pipeThrough(new DecompressionStream('deflate-raw')) : raw;
}

/* ---------- the reader ---------- */
function makeReader() {
  const N = { records: 0, kept: 0 },
    me = {},
    sums = new Map(),
    workouts = [],
    effort = [];
  let exportAbs = 0,
    exportT = 0,
    offset = 0,
    night = -1;

  /* who recorded it */
  const sources = [],
    byName = new Map();
  let lastName = null,
    last = null;
  function source(tag) {
    const n = attr(tag, 'sourceName') || '?';
    if (n !== lastName) {
      lastName = n;
      last = byName.get(n);
      if (!last) {
        last = { i: sources.length, name: plain(n), kind: null, model: '', days: new Map(), n: 0, first: Infinity, last: 0 };
        sources.push(last);
        byName.set(n, last);
      }
    }
    if (!last.kind) {
      const d = attr(tag, 'device') || '';
      if (/model:Watch|name:Apple.?Watch|hardware:Watch/i.test(d)) last.kind = 'watch';
      else if (/model:iPhone|name:iPhone|hardware:iPhone/i.test(d)) last.kind = 'phone';
      const hw = /hardware:([^,&]+(?:,\d+)?)/.exec(d);
      if (hw) last.model = hw[1];
    }
    return last;
  }
  function saw(src, abs) {
    const d = Math.floor(abs / 86400);
    src.n++;
    src.days.set(d, 1);
    if (abs < src.first) src.first = abs;
    if (abs > src.last) src.last = abs;
  }
  const kindOf = s => s.kind || (/watch/i.test(s.name) ? 'watch' : /iphone/i.test(s.name) ? 'phone' : 'app');
  const rank = i => ({ watch: 0, phone: 1, app: 2 })[kindOf(sources[i])];

  /* one value a day: running totals keyed by day */
  const daily = {};
  const slot = (k, d) => {
    const m = daily[k] || (daily[k] = new Map());
    let o = m.get(d);
    if (!o) m.set(d, (o = { s: 0, n: 0, l: null, at: 0 }));
    return o;
  };
  const add = (k, abs, v) => {
    if (!isFinite(v)) return;
    const o = slot(k, Math.floor(abs / 86400));
    o.s += v;
    o.n++;
    if (abs >= o.at) {
      o.l = v;
      o.at = abs;
    }
  };

  /* steps and distance: watch and phone both count, so they are kept apart per 5-minute slot and merged at the end */
  const spans = { steps: new Map(), dist: new Map(), flights: new Map() };
  function span(k, si, a, b, v) {
    const m = spans[k],
      put = (slotNo, x) => {
        const d = Math.floor(slotNo / 288),
          key = d * 1024 + (si & 1023);
        let arr = m.get(key);
        if (!arr) m.set(key, (arr = new Float32Array(288)));
        arr[slotNo - d * 288] += x;
      };
    if (b - a <= 0) return put(Math.floor(a / BUCKET), v);
    const s0 = Math.floor(a / BUCKET),
      s1 = Math.floor((b - 1e-6) / BUCKET);
    if (s0 === s1) return put(s0, v);
    for (let s = s0; s <= s1; s++) put(s, (v * (Math.min(b, (s + 1) * BUCKET) - Math.max(a, s * BUCKET))) / (b - a));
  }
  function merged(k) {
    const days = new Map();
    for (const [key, arr] of spans[k]) {
      const d = Math.floor(key / 1024),
        l = days.get(d) || [];
      l.push([key & 1023, arr]);
      days.set(d, l);
    }
    const out = new Map();
    for (const [d, l] of days) {
      l.sort((a, b) => rank(a[0]) - rank(b[0]));
      let t = 0;
      for (let s = 0; s < 288; s++)
        for (const [, arr] of l)
          if (arr[s] > 0) {
            t += arr[s];
            break;
          }
      out.set(d, t);
    }
    return out;
  }

  /* raw samples needed later to cut out each session */
  const hrT = new Vec(Uint32Array, 1 << 17),
    hrV = new Vec(Uint8Array, 1 << 17);
  const mv = {};
  for (const k of ['foot', 'bike', 'swim'])
    mv[k] = { t: new Vec(Uint32Array), d: new Vec(Uint16Array), m: new Vec(Float32Array), s: new Vec(Uint8Array) };
  const move = (k, si, t0, t1, metres) => {
    const o = mv[k];
    o.t.push(t0);
    o.d.push(Math.min(65535, Math.max(0, t1 - t0)));
    o.m.push(metres);
    o.s.push(si);
  };
  const naps = { a: new Vec(Float64Array), b: new Vec(Float64Array), g: new Vec(Uint8Array), s: new Vec(Uint8Array) };
  const STAGE = { InBed: 0, Awake: 1, AsleepCore: 2, AsleepDeep: 3, AsleepREM: 4, AsleepUnspecified: 5, Asleep: 5 };

  /* what to do with each record type; anything not listed is only counted */
  const avg =
    (k, f = v => v) =>
    (v, u, tag, src, a) =>
      add(k, a, f(v, u));
  const H = {
    [Q + 'HeartRate']: (v, u, tag, src, a, b, t) => {
      if (v > 25 && v < 250) {
        hrT.push(t);
        hrV.push(Math.round(v));
      }
    },
    [Q + 'RestingHeartRate']: avg('rhr'),
    [Q + 'HeartRateVariabilitySDNN']: avg('hrv'),
    [Q + 'WalkingHeartRateAverage']: avg('whr'),
    [Q + 'HeartRateRecoveryOneMinute']: avg('hrr'),
    [Q + 'VO2Max']: avg('vo2'),
    [Q + 'RespiratoryRate']: (v, u, tag, src, a, b) => add('resp', b, v),
    [Q + 'OxygenSaturation']: (v, u, tag, src, a, b) => add('spo2', b, v <= 1.5 ? v * 100 : v),
    [Q + 'AppleSleepingWristTemperature']: (v, u, tag, src, a, b) => add('temp', b, /F/.test(u) ? (v - 32) / 1.8 : v),
    [Q + 'BodyMass']: avg('weight', (v, u) => v * (KG[u] || 1)),
    [Q + 'BodyFatPercentage']: avg('fatpct', v => (v <= 1 ? v * 100 : v)),
    [Q + 'Height']: (v, u) => {
      me.height = Math.round(v * ({ cm: 1, m: 100, ft: 30.48, in: 2.54 }[u] || 1));
    },
    [Q + 'StepCount']: (v, u, tag, src, a, b) => span('steps', src.i, a, b, v),
    [Q + 'FlightsClimbed']: (v, u, tag, src, a, b) => span('flights', src.i, a, b, v),
    [Q + 'DistanceWalkingRunning']: (v, u, tag, src, a, b, t0, t1) => {
      const m = v * (KM[u] || 1) * 1000;
      span('dist', src.i, a, b, m / 1000);
      move('foot', src.i, t0, t1, m);
    },
    [Q + 'DistanceCycling']: (v, u, tag, src, a, b, t0, t1) => move('bike', src.i, t0, t1, v * (KM[u] || 1) * 1000),
    [Q + 'DistanceSwimming']: (v, u, tag, src, a, b, t0, t1) => move('swim', src.i, t0, t1, v * (KM[u] || 0.001) * 1000),
    [Q + 'TimeInDaylight']: avg('light', (v, u) => (u === 'hr' ? v * 60 : u === 's' ? v / 60 : v)),
    [Q + 'DietaryEnergyConsumed']: avg('kcal', (v, u) => v * (KCAL[u] || 1)),
    [Q + 'DietaryProtein']: avg('protein'),
    [Q + 'DietaryCarbohydrates']: avg('carbs'),
    [Q + 'DietaryFatTotal']: avg('fat'),
    [Q + 'DietaryFiber']: avg('fiber'),
    [Q + 'DietaryWater']: avg('water', (v, u) => v * ({ mL: 1, L: 1000, fl_oz_us: 29.5735 }[u] || 1)),
    [Q + 'WorkoutEffortScore']: (v, u, tag, src, a, b, t) => effort.push([t, v, 1]),
    [Q + 'EstimatedWorkoutEffortScore']: (v, u, tag, src, a, b, t) => effort.push([t, v, 0]),
    [C + 'MindfulSession']: (v, u, tag, src, a, b) => add('mind', a, (b - a) / 60),
    [C + 'SleepAnalysis']: (v, u, tag, src, a, b) => {
      const g = STAGE[(attr(tag, 'value') || '').replace('HKCategoryValueSleepAnalysis', '')];
      if (g !== undefined && b > a && b - a < 93600) {
        naps.a.push(a);
        naps.b.push(b);
        naps.g.push(g);
        naps.s.push(src.i);
        night = naps.a.n - 1;
      }
    },
  };

  function onRecord(tag) {
    N.records++;
    night = -1;
    const a0 = 14,
      type = tag.startsWith('<Record type="') ? tag.slice(a0, tag.indexOf('"', a0)) : attr(tag, 'type'),
      h = H[type];
    if (!h) return;
    const src = source(tag);
    if (!stamp(attr(tag, 'startDate'))) return;
    const a = S_abs,
      t0 = S_t;
    let b = a,
      t1 = t0;
    if (stamp(attr(tag, 'endDate'))) {
      b = S_abs;
      t1 = S_t;
    }
    N.kept++;
    saw(src, b);
    h(parseFloat(attr(tag, 'value')), attr(tag, 'unit') || '', tag, src, a, b, t0, t1);
  }

  /* sessions */
  let w = null,
    inActivity = false,
    inCorrelation = false;
  function onWorkout(tag, closed) {
    const s = source(tag);
    if (!stamp(attr(tag, 'startDate'))) {
      w = null;
      return;
    }
    const a = S_abs,
      t0 = S_t;
    stamp(attr(tag, 'endDate'));
    const t1 = S_t;
    saw(s, S_abs);
    const du = attr(tag, 'durationUnit'),
      dv = parseFloat(attr(tag, 'duration'));
    w = {
      type: (attr(tag, 'workoutActivityType') || '').replace('HKWorkoutActivityType', ''),
      abs: a,
      t0,
      t1,
      dur: isFinite(dv) ? dv * (du === 'hr' ? 3600 : du === 's' ? 1 : 60) : t1 - t0,
      src: s.i,
      st: {},
      sub: {},
      files: [],
    };
    const td = parseFloat(attr(tag, 'totalDistance')),
      te = parseFloat(attr(tag, 'totalEnergyBurned'));
    if (td > 0) w.km = td * (KM[attr(tag, 'totalDistanceUnit')] || 1);
    if (te > 0) w.kcal = te * (KCAL[attr(tag, 'totalEnergyBurnedUnit')] || 1);
    if (closed) endWorkout();
  }
  function onStat(tag) {
    if (!w) return;
    const k = (attr(tag, 'type') || '').replace(Q, ''),
      o = {};
    for (const x of ['sum', 'average', 'maximum', 'minimum']) {
      const v = parseFloat(attr(tag, x));
      if (isFinite(v)) o[x] = v;
    }
    o.unit = attr(tag, 'unit') || '';
    (inActivity ? w.sub : w.st)[k] = o;
  }
  function onMeta(tag) {
    const k = attr(tag, 'key'),
      v = attr(tag, 'value') || '';
    if (!w || !k) return;
    if (k === 'HKTimeZone' && !w.moved) {
      const o = zoneOffset(v, w.t0);
      if (o !== null) {
        w.abs += o - (w.abs - w.t0);
        w.moved = true;
      }
    } else if (k === 'HKIndoorWorkout') w.indoor = v === '1';
    else if (k === 'HKElevationAscended') {
      const x = parseFloat(v);
      w.elev = /cm/.test(v) ? x / 100 : /ft/.test(v) ? x * 0.3048 : x;
    } else if (k === 'HKWeatherTemperature') {
      const x = parseFloat(v);
      w.air = /F/.test(v) ? (x - 32) / 1.8 : x;
    }
  }
  function endWorkout() {
    if (w && w.dur > 30) {
      for (const k in w.sub) if (!w.st[k]) w.st[k] = w.sub[k];
      workouts.push(w);
    }
    w = null;
    inActivity = false;
  }

  function onSummary(tag) {
    const d = attr(tag, 'dateComponents');
    if (!d || d < '2010') return;
    const n = civil(+d.slice(0, 4), +d.slice(5, 7), +d.slice(8, 10)),
      f = k => parseFloat(attr(tag, k)),
      e = KCAL[attr(tag, 'activeEnergyBurnedUnit')] || 1;
    sums.set(n, {
      move: f('activeEnergyBurned') * e,
      moveG: f('activeEnergyBurnedGoal') * e,
      ex: f('appleExerciseTime'),
      exG: f('appleExerciseTimeGoal'),
      stand: f('appleStandHours'),
      standG: f('appleStandHoursGoal'),
    });
  }

  /* scan the text tag by tag; a tag cut in half waits for the next chunk */
  let buf = '';
  function feed(text) {
    buf = buf ? buf + text : text;
    let p = 0,
      lt;
    while ((lt = buf.indexOf('<', p)) !== -1) {
      const gt = buf.indexOf('>', lt);
      if (gt === -1) break;
      const c = buf.charCodeAt(lt + 1),
        c2 = buf.charCodeAt(lt + 2);
      p = gt + 1;
      if (c === 82) {
        if (!inCorrelation) onRecord(buf.slice(lt, p));
      } // <Record: copies inside a <Correlation> are also listed on their own
      else if (c === 77 && c2 === 101) {
        if (night >= 0 && !w) {
          const t = buf.slice(lt, p);
          if (t.includes('"HKTimeZone"')) {
            const at = naps.a.a[night],
              o = zoneOffset(attr(t, 'value') || '', at - offset);
            if (o !== null && o !== offset) {
              naps.a.a[night] += o - offset;
              naps.b.a[night] += o - offset;
            }
            night = -1;
          }
        } else if (w) {
          if (buf.charCodeAt(lt + 3) === 116) onMeta(buf.slice(lt, p));
        } else if (buf.startsWith('<Me ', lt)) {
          const b = attr(buf.slice(lt, p), 'HKCharacteristicTypeIdentifierDateOfBirth');
          if (b) me.born = b;
        }
      } else if (c === 87) {
        // <Workout…
        const t = buf.slice(lt, p),
          shut = t.endsWith('/>');
        if (t.startsWith('<WorkoutStatistics')) onStat(t);
        else if (t.startsWith('<WorkoutActivity')) inActivity = !shut;
        else if (t.startsWith('<Workout ')) onWorkout(t, shut);
      } else if (c === 47) {
        if (buf.startsWith('</Workout>', lt)) endWorkout();
        else if (buf.startsWith('</WorkoutActivity', lt)) inActivity = false;
        else if (buf.startsWith('</Correlation', lt)) inCorrelation = false;
      } else if (c === 65) {
        const t = buf.slice(lt, p);
        if (t.startsWith('<ActivitySummary')) onSummary(t);
      } else if (c === 70) {
        const t = buf.slice(lt, p);
        if (w && t.startsWith('<FileReference')) {
          const f = attr(t, 'path');
          if (f) w.files.push(plain(f));
        }
      } else if (c === 67) {
        const t = buf.slice(lt, p);
        if (t.startsWith('<Correlation') && !t.endsWith('/>')) inCorrelation = true;
      } else if (c === 69) {
        const t = buf.slice(lt, p);
        if (t.startsWith('<ExportDate') && stamp(attr(t, 'value'))) {
          exportAbs = S_abs;
          exportT = S_t;
          offset = S_abs - S_t;
        }
      }
    }
    buf = lt === -1 ? '' : buf.slice(lt);
  }

  /* ---------- nights ---------- */
  function nights() {
    const by = new Map(),
      n = naps.a.n;
    for (let i = 0; i < n; i++) {
      const d = Math.floor((naps.b.a[i] + 21600) / 86400),
        l = by.get(d) || [];
      l.push(i);
      by.set(d, l);
    } // a night belongs to the day you woke up; 18:00 is the cut
    const out = new Map();
    for (const [d, idx] of by) {
      const per = new Map();
      for (const i of idx) {
        const s = naps.s.a[i],
          l = per.get(s) || [];
        l.push({ a: naps.a.a[i], b: naps.b.a[i], g: naps.g.a[i] });
        per.set(s, l);
      }
      let best = null;
      for (const [s, l] of per) {
        l.sort((x, y) => x.a - y.a || y.b - x.b);
        const parts = [];
        let end = -Infinity;
        for (const x of l)
          if (x.g > 0) {
            const a = Math.max(x.a, end);
            if (x.b > a) {
              parts.push({ a, b: x.b, g: x.g });
              end = x.b;
            }
          }
        const m = [0, 0, 0, 0, 0, 0];
        for (const x of parts) m[x.g] += x.b - x.a;
        const bed = l.filter(x => x.g === 0),
          asleep = m[2] + m[3] + m[4] + m[5],
          staged = m[3] + m[4] > 0;
        const score = (staged ? 1e6 : 0) + (rank(s) === 0 ? 1e5 : 0) + asleep;
        if (asleep > 0 && (!best || score > best.score)) best = { score, parts, m, asleep, bed, staged };
      }
      if (!best) continue;
      const blocks = [];
      for (const x of best.parts) {
        const l = blocks[blocks.length - 1];
        if (l && x.a - l.b < 5400) {
          l.b = x.b;
          l.p.push(x);
          if (x.g > 1) l.s += x.b - x.a;
        } else blocks.push({ a: x.a, b: x.b, p: [x], s: x.g > 1 ? x.b - x.a : 0 });
      }
      blocks.sort((x, y) => y.s - x.s);
      const mainB = blocks[0];
      while (mainB.p.length > 1 && mainB.p[0].g === 1) mainB.a = (mainB.p.shift(), mainB.p[0].a);
      while (mainB.p.length > 1 && mainB.p[mainB.p.length - 1].g === 1) {
        mainB.p.pop();
        mainB.b = mainB.p[mainB.p.length - 1].b;
      }
      const mid = d * 86400;
      out.set(d, {
        asleep: best.asleep / 60,
        deep: best.staged ? best.m[3] / 60 : null,
        rem: best.staged ? best.m[4] / 60 : null,
        core: best.staged ? (best.m[2] + best.m[5]) / 60 : null,
        awake: mainB.p.reduce((t, x) => t + (x.g === 1 ? x.b - x.a : 0), 0) / 60,
        bed: (mainB.a - mid) / 60,
        wake: (mainB.b - mid) / 60,
        seg: mainB.p,
        mid,
      });
    }
    return out;
  }

  /* ---------- sessions ---------- */
  const lower = (a, n, v) => {
    let lo = 0,
      hi = n;
    while (lo < hi) {
      const m = (lo + hi) >> 1;
      if (a[m] < v) lo = m + 1;
      else hi = m;
    }
    return lo;
  };
  const wantMove = t =>
    /Cycling|HandCycling/.test(t) ? 'bike' : /Swim/.test(t) ? 'swim' : /Running|Walking|Hiking|Wheelchair|Track/.test(t) ? 'foot' : null;
  function finishSessions(HT, HV, hn) {
    workouts.sort((a, b) => a.t0 - b.t0);
    const keep = [];
    for (const x of workouts) {
      // the same run saved twice (Watch and Strava, or one app writing it twice): keep the watch's copy, or the fuller one
      const y = keep.find(
        k =>
          k.t1 > x.t0 &&
          Math.min(k.t1, x.t1) - Math.max(k.t0, x.t0) > 0.6 * Math.min(k.t1 - k.t0, x.t1 - x.t0) &&
          (k.src !== x.src || (k.t0 === x.t0 && k.type === x.type)) &&
          keep.indexOf(k) >= keep.length - 6,
      );
      if (!y) {
        keep.push(x);
        continue;
      }
      const better = rank(x.src) - rank(y.src) || Object.keys(y.st).length - Object.keys(x.st).length,
        [win, lose] = better < 0 ? [x, y] : [y, x];
      win.km = win.km || lose.km;
      if (!win.files.length) win.files = lose.files;
      if (win === x) keep[keep.indexOf(y)] = x;
      N.doubles = (N.doubles || 0) + 1;
    }
    effort.sort((a, b) => a[0] - b[0] || a[2] - b[2]);
    for (const k in mv) {
      const o = mv[k],
        n = o.t.n,
        ix = new Uint32Array(n).map((_, i) => i);
      let sorted = true;
      for (let i = 1; i < n; i++)
        if (o.t.a[i] < o.t.a[i - 1]) {
          sorted = false;
          break;
        }
      o.ix = sorted ? ix : ix.sort((a, b) => o.t.a[a] - o.t.a[b]);
      o.st = Float64Array.from(o.ix, i => o.t.a[i]);
    }
    return keep.map((x, i) => {
      const st = x.st,
        H = st.HeartRate || {},
        o = {
          id: 'w' + x.t0,
          ty: x.type,
          t: x.t0,
          d: isoDay(Math.floor(x.abs / 86400)),
          at: Math.floor((x.abs % 86400) / 60),
          s: Math.round(x.dur),
        };
      const ds = st.DistanceWalkingRunning || st.DistanceCycling || st.DistanceSwimming || st.DistanceWheelchair;
      const km = ds && ds.sum ? ds.sum * (KM[ds.unit] || 1) : x.km;
      if (km > 0.05) o.km = r2(km);
      const en = st.ActiveEnergyBurned;
      const kc = en && en.sum ? en.sum * (KCAL[en.unit] || 1) : x.kcal;
      if (kc) o.kcal = r0(kc);
      if (x.indoor) o.in = 1;
      if (x.elev > 0) o.up = r0(x.elev);
      if (x.air != null) o.air = r0(x.air);
      o.src = x.src;
      if (st.RunningPower?.average) o.pw = r0(st.RunningPower.average);
      else if (st.CyclingPower?.average) o.pw = r0(st.CyclingPower.average);
      if (st.RunningStrideLength?.average) o.str = r2(st.RunningStrideLength.average * (st.RunningStrideLength.unit === 'cm' ? 0.01 : 1));
      if (st.RunningGroundContactTime?.average) o.gct = r0(st.RunningGroundContactTime.average);
      if (st.StepCount?.sum && /Running/.test(x.type)) o.cad = r0(st.StepCount.sum / (x.dur / 60));
      const ef = effort.filter(e => Math.abs(e[0] - x.t0) < 90);
      if (ef.length) o.ef = r1(ef[ef.length - 1][1]);
      /* heart rate inside the session: mean, peak, and seconds spent at each beat count, so zones can be redrawn for any limits */
      const a = lower(HT, hn, x.t0),
        b = lower(HT, hn, x.t1 + 1),
        bins = new Float64Array(256);
      let tot = 0,
        sum = 0,
        mx = 0;
      for (let k = a; k < b; k++) {
        const dt = Math.min(60, (k + 1 < b ? HT[k + 1] : x.t1) - HT[k]);
        if (dt <= 0) continue;
        bins[HV[k]] += dt;
        tot += dt;
        sum += dt * HV[k];
        if (HV[k] > mx) mx = HV[k];
      }
      const hrAvg = H.average || (tot > 60 ? sum / tot : null);
      if (hrAvg) o.hr = r0(hrAvg);
      if (H.maximum || mx) o.mx = r0(H.maximum || mx);
      if (tot > 60) {
        let lo = 0,
          hi = 255;
        while (!bins[lo]) lo++;
        while (!bins[hi]) hi--;
        o.hb = [lo, ...Array.from(bins.slice(lo, hi + 1), r0)];
      }
      x.hrA = a;
      x.hrB = b;
      x.out = o;
      x.kmv = km;
      /* distance against time, from the watch's own distance samples */
      const mk = wantMove(x.type),
        M = mk && mv[mk];
      if (M && km > 0.2) {
        const i0 = lower(M.st, M.st.length, x.t0 - 30),
          i1 = lower(M.st, M.st.length, x.t1 + 1),
          per = new Map();
        for (let k = i0; k < i1; k++) {
          const j = M.ix[k];
          per.set(M.s.a[j], (per.get(M.s.a[j]) || 0) + M.m.a[j]);
        }
        let pick = per.has(x.src) ? x.src : [...per.keys()].sort((p, q) => rank(p) - rank(q))[0];
        if (pick !== undefined && per.get(pick) > km * 500) {
          const ds2 = [];
          for (let k = i0; k < i1; k++) if (M.s.a[M.ix[k]] === pick) ds2.push(M.d.a[M.ix[k]]);
          ds2.sort((p, q) => p - q);
          const md = ds2[ds2.length >> 1],
            most = md < 30 ? md * 8 + 30 : Infinity; // a coarse all-day sample lying over the fine ones is ignored
          const T = [0],
            D = [0];
          let cum = 0;
          for (let k = i0; k < i1; k++) {
            const j = M.ix[k];
            if (M.s.a[j] !== pick || M.d.a[j] > most) continue;
            const s = Math.max(0, M.t.a[j] - x.t0),
              e = Math.min(x.t1 - x.t0, s + M.d.a[j]);
            if (e <= T[T.length - 1]) {
              cum += M.m.a[j];
              D[D.length - 1] = cum;
              continue;
            }
            if (s > T[T.length - 1]) {
              T.push(s);
              D.push(cum);
            }
            cum += M.m.a[j];
            T.push(e);
            D.push(cum);
          }
          if (T.length > 6) {
            const f = (km * 1000) / cum;
            for (let k = 0; k < D.length; k++) D[k] *= f;
            x.T = T;
            x.D = D;
            if (mk === 'foot' && /Running/.test(x.type)) {
              const be = {};
              for (const m of [1000, 5000, 10000, 21097.5])
                if (D[D.length - 1] >= m) be[m === 21097.5 ? 'hm' : m / 1000] = fastest(T, D, m);
              if (Object.keys(be).length) o.best = be;
            }
          }
        }
      }
      return x;
    });
  }
  const at = (X, Y, x) => {
    let lo = 0,
      hi = X.length - 1;
    if (x <= X[0]) return Y[0];
    if (x >= X[hi]) return Y[hi];
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (X[m] <= x) lo = m;
      else hi = m;
    }
    return X[hi] === X[lo] ? Y[lo] : Y[lo] + ((Y[hi] - Y[lo]) * (x - X[lo])) / (X[hi] - X[lo]);
  };
  function fastest(T, D, m) {
    let best = Infinity,
      i = 0;
    for (let j = 1; j < D.length; j++) {
      while (i + 1 < j && D[j] - D[i + 1] >= m) i++;
      if (D[j] - D[i] >= m) {
        const s = T[j] - at(D, T, D[j] - m);
        if (s < best) best = s;
      }
    }
    return isFinite(best) ? Math.round(best) : null;
  }

  /* a session's curves: heart rate, speed and height at even time steps, plus km and mile splits */
  function curves(x, HT, HV, gpx) {
    const dur = x.t1 - x.t0,
      step = Math.max(5, Math.ceil(dur / 240)),
      n = Math.max(2, Math.ceil(dur / step)),
      hs = new Float64Array(n),
      hc = new Uint16Array(n);
    for (let k = x.hrA; k < x.hrB; k++) {
      const i = Math.min(n - 1, Math.floor((HT[k] - x.t0) / step));
      hs[i] += HV[k];
      hc[i]++;
    }
    const c = { step, hr: Array.from(hs, (v, i) => (hc[i] ? Math.round(v / hc[i]) : null)) };
    if (hc.every(v => !v)) delete c.hr;
    if (!x.T && gpx && gpx.D[gpx.D.length - 1] > 400) {
      x.T = gpx.T;
      const f = x.kmv ? (x.kmv * 1000) / gpx.D[gpx.D.length - 1] : 1;
      x.D = gpx.D.map(v => (f > 0.85 && f < 1.15 ? v * f : v));
    }
    if (x.T) {
      const win = Math.max(30, step * 2);
      c.v = Array.from({ length: n }, (_, i) => {
        const a = clamp((i + 0.5) * step - win / 2, 0, Math.max(0, dur - win)),
          b = Math.min(dur, a + win);
        return Math.max(0, Math.round(((at(x.T, x.D, b) - at(x.T, x.D, a)) / Math.max(1, b - a)) * 100));
      }); // cm per second
      const cut = unit => {
        const out = [],
          end = x.D[x.D.length - 1];
        let t0 = 0;
        for (let d = unit; ; d += unit) {
          const full = d <= end + 1,
            t1 = full ? at(x.D, x.T, Math.min(d, end)) : x.T[x.T.length - 1],
            part = full ? 1 : (end - (d - unit)) / unit;
          if (part < 0.08) break;
          let s = 0,
            m = 0;
          for (let k = x.hrA; k < x.hrB; k++) {
            const q = HT[k] - x.t0;
            if (q >= t0 && q < t1) {
              s += HV[k];
              m++;
            }
          }
          out.push([Math.round(t1 - t0), m ? Math.round(s / m) : null, r2(part)]);
          t0 = t1;
          if (!full || out.length > 200) break;
        }
        return out;
      };
      c.km = cut(1000);
      c.mi = cut(1609.344);
    }
    if (gpx) {
      c.el = Array.from({ length: n }, (_, i) => r1(at(gpx.T, gpx.E, (i + 0.5) * step)));
      if (gpx.xy) c.xy = gpx.xy;
    }
    return c;
  }

  /* a route file: kept as metres around its own middle, never as latitude and longitude, with 500 m cut off both ends */
  function route(text, x) {
    const T = [],
      X = [],
      Y = [],
      E = [];
    let la0 = null,
      lo0 = 0,
      k = 1,
      p = 0,
      i;
    while ((i = text.indexOf('<trkpt', p)) !== -1) {
      let e = text.indexOf('</trkpt>', i);
      if (e === -1) e = text.length;
      const s = text.slice(i, e);
      p = e + 1;
      const la = parseFloat(attr(s, 'lat')),
        lo = parseFloat(attr(s, 'lon')),
        t = Date.parse((/<time>([^<]+)/.exec(s) || [])[1]) / 1000,
        el = parseFloat((/<ele>([^<]+)/.exec(s) || [])[1]),
        acc = parseFloat((/<hAcc>([^<]+)/.exec(s) || [])[1]);
      if (!isFinite(la) || !isFinite(lo) || !isFinite(t) || acc > 60) continue;
      if (la0 === null) {
        la0 = la;
        lo0 = lo;
        k = Math.cos((la * Math.PI) / 180);
      }
      const q = t - x.t0;
      if (q < -60 || q > x.t1 - x.t0 + 60 || (T.length && q <= T[T.length - 1])) continue;
      T.push(Math.max(0, q));
      X.push((lo - lo0) * 111320 * k);
      Y.push((la - la0) * 110540);
      E.push(isFinite(el) ? el : E[E.length - 1] || 0);
    }
    return T.length > 20 ? { T, X, Y, E } : null;
  }
  function join(parts) {
    const g = { T: [], X: [], Y: [], E: [], D: [] };
    parts.sort((a, b) => a.T[0] - b.T[0]);
    let bx = 0,
      by = 0;
    for (const q of parts)
      for (let i = 0; i < q.T.length; i++) {
        if (g.T.length && q.T[i] <= g.T[g.T.length - 1]) continue;
        g.T.push(q.T[i]);
        g.X.push(q.X[i] + bx);
        g.Y.push(q.Y[i] + by);
        g.E.push(q.E[i]);
      }
    let d = 0;
    g.D.push(0);
    for (let i = 1; i < g.T.length; i++) {
      d += Math.hypot(g.X[i] - g.X[i - 1], g.Y[i] - g.Y[i - 1]);
      g.D.push(d);
    }
    const sm = g.E.map((_, i) => {
      let s = 0,
        n = 0;
      for (let j = Math.max(0, i - 6); j <= Math.min(g.E.length - 1, i + 6); j++) {
        s += g.E[j];
        n++;
      }
      return s / n;
    });
    g.E = sm;
    const CUT = 500;
    if (d > CUT * 2 + 600) {
      const n = 240,
        px = [],
        py = [];
      for (let i = 0; i < n; i++) {
        const q = CUT + ((d - 2 * CUT) * i) / (n - 1);
        px.push(at(g.D, g.X, q));
        py.push(at(g.D, g.Y, q));
      }
      const mx = (Math.min(...px) + Math.max(...px)) / 2,
        my = (Math.min(...py) + Math.max(...py)) / 2;
      g.xy = [px.map(v => Math.round(v - mx)), py.map(v => Math.round(v - my))];
    }
    return g;
  }

  /* ---------- put it all together ---------- */
  async function finish(readRoute, note = () => {}) {
    if (buf) buf = '';
    const n = hrT.n;
    let HT = hrT.a.subarray(0, n),
      HV = hrV.a.subarray(0, n),
      sorted = true;
    for (let i = 1; i < n; i++)
      if (HT[i] < HT[i - 1]) {
        sorted = false;
        break;
      }
    if (!sorted) {
      const z = new Float64Array(n);
      for (let i = 0; i < n; i++) z[i] = HT[i] * 256 + HV[i];
      z.sort();
      HT = new Uint32Array(n);
      HV = new Uint8Array(n);
      for (let i = 0; i < n; i++) {
        HT[i] = Math.floor(z[i] / 256);
        HV[i] = z[i] % 256;
      }
    }
    const ses = finishSessions(HT, HV, n),
      nt = nights(),
      steps = merged('steps'),
      dist = merged('dist'),
      fl = merged('flights');
    let lo = Infinity,
      hi = exportAbs ? Math.floor(exportAbs / 86400) : 0;
    const see = d => {
      if (d > 14600 && d < lo) lo = d;
      if (!exportAbs && d > hi) hi = d;
    };
    for (const m of [nt, steps, sums]) for (const d of m.keys()) see(d);
    for (const k of ['hrv', 'rhr', 'weight', 'vo2']) for (const d of (daily[k] || new Map()).keys()) see(d);
    for (const x of ses) see(Math.floor(x.abs / 86400));
    if (lo === Infinity) throw new Error('empty');
    lo = Math.max(lo, hi - 3652);
    const len = hi - lo + 1,
      col = {},
      put = (k, m, f) => {
        const a = new Array(len).fill(null);
        let any = false;
        for (const [d, v] of m) {
          const i = d - lo;
          if (i >= 0 && i < len) {
            const y = f(v);
            if (y != null) {
              a[i] = y;
              any = true;
            }
          }
        }
        if (any) col[k] = a;
      };
    const mean = f => o => f(o.s / o.n),
      lastV = f => o => f(o.l),
      total = f => o => f(o.s);
    put('steps', steps, r0);
    put('dist', dist, r2);
    put('flights', fl, r0);
    for (const [k, f] of [
      ['rhr', r1],
      ['hrv', r1],
      ['whr', r0],
      ['hrr', r0],
      ['vo2', r1],
      ['resp', r1],
      ['spo2', r1],
      ['temp', r2],
    ])
      if (daily[k]) put(k, daily[k], mean(f));
    for (const k of ['weight', 'fatpct']) if (daily[k]) put(k, daily[k], lastV(r1));
    for (const k of ['light', 'kcal', 'protein', 'carbs', 'fat', 'fiber', 'water', 'mind']) if (daily[k]) put(k, daily[k], total(r0));
    for (const k of ['move', 'moveG', 'ex', 'exG', 'stand', 'standG']) put(k, sums, o => (o[k] > 0 || !/G$/.test(k) ? r0(o[k]) : null));
    for (const k of ['asleep', 'deep', 'rem', 'core', 'awake', 'bed', 'wake']) put(k, nt, o => r0(o[k]));
    const seg = {};
    for (const [d, o] of nt) if (d > hi - KEEP_NIGHTS) seg[isoDay(d)] = o.seg.map(x => [r0((x.a - o.mid) / 60), r1((x.b - x.a) / 60), x.g]);
    /* curves for the latest sessions */
    const curve = {},
      late = ses.filter(x => x.hrB - x.hrA > 10 || x.files.length).slice(-KEEP_STREAMS);
    for (let i = 0; i < late.length; i++) {
      const x = late[i];
      let g = null;
      if (x.files.length && readRoute) {
        const ps = [];
        for (const f of x.files) {
          try {
            const t = await readRoute(f);
            const q = t && route(t, x);
            if (q) ps.push(q);
          } catch (e) {
            /* a damaged route file only loses its map */
          }
        }
        if (ps.length) g = join(ps);
      }
      const c = curves(x, HT, HV, g);
      if (c.hr || c.v) curve[x.out.id] = c;
      if (i % 6 === 0) note(i / late.length);
    }
    /* sources are listed busiest first, so each session's source number moves with them */
    const order = sources.map((x, i) => i).sort((a, b) => sources[b].days.size - sources[a].days.size || sources[b].n - sources[a].n);
    for (const x of ses) x.out.src = order.indexOf(x.out.src);
    const born = me.born && /^\d{4}-\d\d-\d\d$/.test(me.born) ? Date.parse(me.born) / 864e5 : null,
      age = born ? Math.floor((hi - born) / 365.2425) : null;
    return {
      v: 1,
      pulled: new Date((exportT || Date.now() / 1000) * 1000).toISOString(),
      tz: offset,
      start: isoDay(lo),
      end: isoDay(hi),
      age: age > 5 && age < 110 ? age : null,
      height: me.height || null,
      counts: { records: N.records, used: N.kept, doubles: N.doubles || 0, heart: n },
      col,
      seg,
      sessions: ses.map(x => x.out),
      curve,
      sources: order
        .map(i => sources[i])
        .map(s => ({
          name: s.name,
          kind: kindOf(s),
          model: s.model,
          n: s.n,
          days: s.days.size,
          first: isFinite(s.first) ? isoDay(Math.floor(s.first / 86400)) : null,
          last: s.last ? isoDay(Math.floor(s.last / 86400)) : null,
          at: s.last ? Math.floor((s.last % 86400) / 60) : null,
        })),
    };
  }
  return { feed, finish };
}

async function readExport(file, progress = () => {}, loose = []) {
  // loose: route files, when a folder was dropped instead of the zip
  if (typeof DecompressionStream === 'undefined') throw new Error('old-browser');
  let xml = null,
    entries = null;
  const head = new Uint8Array(await file.slice(0, 4).arrayBuffer()),
    isZip = head[0] === 80 && head[1] === 75;
  if (isZip) {
    entries = await zipEntries(file);
    const c = entries
      .filter(e => /\.xml$/i.test(e.name) && !/_cda\.xml$/i.test(e.name) && !/__MACOSX/.test(e.name))
      .sort((a, b) => b.usize - a.usize);
    if (!c.length) throw new Error('no-xml');
    xml = c[0];
  } else if (head[0] !== 60 && head[0] !== 0xef) throw new Error('not-zip');
  const rd = makeReader(),
    dec = new TextDecoder(),
    size = isZip ? xml.usize : file.size,
    stream = isZip ? await entryStream(file, xml) : file.stream(),
    it = stream.getReader();
  let done = 0,
    tick = 0,
    first = true;
  for (;;) {
    const { value, done: end } = await it.read();
    if (end) break;
    const text = dec.decode(value, { stream: true });
    if (first && text.length > 40) {
      first = false;
      if (!/HealthData|<\?xml/.test(text.slice(0, 4000))) throw new Error('not-health');
    }
    rd.feed(text);
    done += value.length;
    if (done - tick > 4e6) {
      tick = done;
      progress('read', Math.min(1, done / size), done, size);
    }
  }
  rd.feed(dec.decode());
  progress('sum', 0);
  const byPath = new Map((entries || []).filter(e => /\.gpx$/i.test(e.name)).map(e => [e.name.split('/').pop(), e]));
  const byFile = new Map(loose.map(f => [f.name, f]));
  const readRoute = async path => {
    const n = path.split('/').pop(),
      e = byPath.get(n),
      f = byFile.get(n);
    return e ? new Response(await entryStream(file, e)).text() : f ? f.text() : null;
  };
  return rd.finish(byPath.size || byFile.size ? readRoute : null, f => progress('sum', f));
}
if (typeof self !== 'undefined' && typeof WorkerGlobalScope !== 'undefined')
  self.onmessage = async e => {
    try {
      const data = await readExport(e.data.file, (stage, f, a, b) => self.postMessage({ stage, f, a, b }), e.data.routes);
      self.postMessage({ data });
    } catch (err) {
      self.postMessage({ error: String((err && err.message) || err) });
    }
  };
if (typeof module !== 'undefined') module.exports = { readExport, makeReader };
