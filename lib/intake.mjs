// Turns what Health Auto Export sends (its JSON, version 2) into the numbers the dashboard keeps. Everything else is dropped here:
// routes, device names and metrics no screen uses never reach the store.

/* '2026-12-22 19:05:00 +0530' as the phone's own day, the minute of that day, and seconds since 1970 */
const STAMP = /^(\d{4}-\d\d-\d\d)[T\s](\d{1,2}):(\d\d)(?::(\d\d))?(?:\.\d+)?\s*([AP]M)?\s*(Z|[+-]\d\d:?\d\d)?$/i;
function stamp(text) {
  const m = STAMP.exec(String(text ?? '').trim());
  if (!m) return null;
  const hour = m[5] ? (+m[2] % 12) + (/p/i.test(m[5]) ? 12 : 0) : +m[2],
    zone = (m[6] ?? 'Z').replace(/^([+-]\d\d):?(\d\d)$/, '$1:$2').toUpperCase(),
    t = Date.parse(`${m[1]}T${String(hour).padStart(2, '0')}:${m[3]}:${m[4] ?? '00'}${zone}`) / 1000;
  return isNaN(t) ? null : { day: m[1], minute: hour * 60 + +m[3], t };
}
const shift = (day, n) => new Date(Date.parse(day) + n * 864e5).toISOString().slice(0, 10);
const round = (v, digits = 0) => Math.round(v * 10 ** digits) / 10 ** digits;
const mean = list => list.reduce((a, b) => a + b, 0) / list.length;

/* ---------- units ---------- */
const TO = {
  kcal: { kj: v => v / 4.184 },
  km: { mi: v => v * 1.609344, m: v => v / 1000, yd: v => v * 0.0009144 },
  kg: { lb: v => v * 0.45359237, lbs: v => v * 0.45359237, st: v => v * 6.35029318 },
  min: { hr: v => v * 60, h: v => v * 60, s: v => v / 60, sec: v => v / 60 },
  c: { degf: v => (v - 32) / 1.8, '°f': v => (v - 32) / 1.8 },
};
const convert = (v, units, to) => (TO[to]?.[String(units ?? '').toLowerCase()] ?? (x => x))(v);
const amount = (x, to) => (typeof x?.qty === 'number' ? convert(x.qty, x.units, to) : null);

/* ---------- daily numbers: the app's name for it, ours, how several readings in one day combine, decimals, unit ---------- */
const total = list => list.reduce((a, b) => a + b, 0),
  latest = list => list.at(-1);
const METRICS = [
  [/^step_count$/, 'steps', total],
  [/^walking_running_distance$/, 'dist', total, 2, 'km'],
  [/^flights_climbed$/, 'flights', total],
  [/^active_energy/, 'move', total, 0, 'kcal'],
  [/exercise_time$/, 'ex', total, 0, 'min'],
  [/stand_hours?$/, 'stand', total],
  [/^resting_heart_rate$/, 'rhr', mean, 1],
  [/^heart_rate_variability/, 'hrv', mean, 1],
  [/^walking_heart_rate/, 'whr', mean],
  [/^(cardio|heart_rate)_recovery/, 'hrr', mean],
  [/^vo2_?max/, 'vo2', mean, 1],
  [/^respiratory_rate$/, 'resp', mean, 1],
  [/oxygen_saturation$/, 'spo2', mean, 1],
  [/wrist_temperature$/, 'temp', mean, 2, 'c'],
  [/^(weight_)?body_mass$/, 'weight', latest, 1, 'kg'],
  [/^body_fat/, 'fatpct', latest, 1],
  [/daylight$/, 'light', total, 0, 'min'],
  [/^mindful/, 'mind', total, 0, 'min'],
  [/^dietary_energy/, 'kcal', total, 0, 'kcal'],
  [/^(dietary_)?protein$/, 'protein', total],
  [/^(dietary_)?carbohydrates$/, 'carbs', total],
  [/^(dietary_|total_)?fat(_total)?$/, 'fat', total],
];
function metric(days, { name, units, data }) {
  const [, key, combine, digits, to] = METRICS.find(([is]) => is.test(name)) ?? [];
  if (!key) return;
  const by = {};
  for (const point of data ?? []) {
    const at = stamp(point.date),
      v = point.qty ?? point.Avg ?? point.avg;
    if (at && typeof v === 'number') (by[at.day] ??= []).push(convert(v, units, to));
  }
  for (const [day, list] of Object.entries(by)) {
    const v = combine(list);
    (days[day] ??= {})[key] = round(/^(spo2|fatpct)$/.test(key) && v <= 1.5 ? v * 100 : v, digits);
  }
}
/* A night belongs to the day you woke up, and 18:00 starts the next one, the same rule the export reader uses. */
function night(days, x, units) {
  const from = stamp(x.sleepStart ?? x.inBedStart),
    to = stamp(x.sleepEnd ?? x.inBedEnd),
    part = k => (typeof x[k] === 'number' ? round(convert(x[k], units, 'min')) : null),
    stages = ['core', 'deep', 'rem'].map(part),
    asleep = part('totalSleep') || stages.reduce((a, b) => a + (b ?? 0), 0) || part('asleep');
  if (!from || !to || !asleep) return;
  const day = to.minute >= 1080 ? shift(to.day, 1) : to.day,
    o = (days[day] ??= {}),
    minute = at => at.minute + ((Date.parse(at.day) - Date.parse(day)) / 864e5) * 1440;
  if (o.asleep > asleep) return; // a nap doesn't replace the night
  Object.assign(o, { asleep, bed: minute(from), wake: minute(to), awake: part('awake') });
  if (stages[1] || stages[2]) Object.assign(o, { core: stages[0], deep: stages[1], rem: stages[2] });
}

/* ---------- workouts ---------- */
const SPORTS = { Run: 'Running', Walk: 'Walking', Hike: 'Hiking', Swim: 'Swimming', Cycle: 'Cycling', Ride: 'Cycling', Bike: 'Cycling' };
function sport(name = 'Other') {
  const bare = name
    .replace(/^(outdoor|indoor|pool|open water)\s+/i, '')
    .replace(/(^|[\s-]+)(\w)/g, (m, gap, letter) => letter.toUpperCase());
  return SPORTS[bare] ?? bare.replace(/\W/g, '');
}
function workout(w) {
  const from = stamp(w.start),
    to = stamp(w.end);
  if (!from || !to || to.t <= from.t) return null;
  const long = to.t - from.t,
    o = { id: 'w' + from.t, ty: sport(w.name), t: from.t, d: from.day, at: from.minute },
    set = (k, v, digits) => v > 0 && (o[k] = round(v, digits));
  o.s = Math.round(w.duration > 0 && w.duration <= long + 1 ? w.duration : long);
  set('km', amount(w.distance, 'km'), 2);
  set('kcal', amount(w.activeEnergyBurned ?? w.activeEnergy, 'kcal'));
  if (w.isIndoor || /^indoor/i.test(w.name)) o.in = 1;
  const beats = (w.heartRateData ?? [])
    .map(p => ({ t: stamp(p.date)?.t, v: Math.round(p.Avg ?? p.avg ?? p.qty), top: p.Max ?? p.max ?? p.Avg }))
    .filter(p => p.t >= from.t - 60 && p.t <= to.t && p.v > 25 && p.v < 250)
    .sort((a, b) => a.t - b.t);
  set('hr', amount(w.avgHeartRate) ?? amount(w.heartRate?.avg) ?? (beats.length ? mean(beats.map(p => p.v)) : null));
  set('mx', amount(w.maxHeartRate) ?? amount(w.heartRate?.max) ?? (beats.length ? Math.max(...beats.map(p => p.top)) : null));
  if (beats.length < 3) return { o };
  /* seconds spent at each heart rate, and the curve at even steps, in the shapes the export reader makes */
  const lo = Math.min(...beats.map(p => p.v)),
    held = new Array(Math.max(...beats.map(p => p.v)) - lo + 1).fill(0),
    step = Math.max(60, Math.ceil(long / 240)),
    slots = Array.from({ length: Math.max(2, Math.ceil(long / step)) }, () => []);
  beats.forEach((p, i) => {
    held[p.v - lo] += Math.round(Math.min(90, (beats[i + 1]?.t ?? Math.min(to.t, p.t + 60)) - p.t));
    slots[Math.min(slots.length - 1, Math.max(0, Math.floor((p.t - from.t) / step)))].push(p.v);
  });
  o.hb = [lo, ...held];
  return { o, curve: { step, hr: slots.map(list => (list.length ? Math.round(mean(list)) : null)) } };
}

export function intake(payload) {
  const { metrics = [], workouts = [] } = payload?.data ?? {},
    days = {},
    list = [],
    curve = {};
  for (const m of metrics) {
    if (m.name === 'sleep_analysis') for (const x of m.data ?? []) night(days, x, m.units ?? 'hr');
    else metric(days, m);
  }
  for (const w of workouts) {
    const made = workout(w);
    if (!made) continue;
    list.push(made.o);
    if (made.curve) curve[made.o.id] = made.curve;
  }
  return { days, list, curve };
}

/* The newest numbers win. The first day of a longer stretch may have been cut off partway, so it only fills what is missing. */
export function addDays(old, fresh, at) {
  const days = { ...old?.days },
    names = Object.keys(fresh).sort();
  for (const day of names)
    days[day] = day === names[0] && names.length > 1 ? { ...fresh[day], ...days[day] } : { ...days[day], ...fresh[day] };
  return { at, days };
}
const KEEP_CURVES = 90;
export function addWorkouts(old, fresh, at) {
  const by = new Map([...(old?.list ?? []), ...fresh.list].map(s => [s.id, s])),
    list = [...by.values()].sort((a, b) => a.t - b.t),
    all = { ...old?.curve, ...fresh.curve },
    kept = list.filter(s => all[s.id]).slice(-KEEP_CURVES);
  return { at, list, curve: Object.fromEntries(kept.map(s => [s.id, all[s.id]])) };
}

/* What the public page may show of them: tennis, in the same columns as public/tennis.json. */
export function publicRows(workouts, swing) {
  const minute = t => Date.parse(t.slice(0, 16) + 'Z') / 6e4,
    counted = JSON.parse(swing?.s ?? '[]');
  return (workouts?.list ?? [])
    .filter(s => s.ty === 'Tennis' && s.s >= 300 && s.s < 4 * 3600)
    .map(s => {
      const start = `${s.d}T${String(Math.floor(s.at / 60)).padStart(2, '0')}:${String(s.at % 60).padStart(2, '0')}`,
        match = counted.find(r => Math.abs(minute(r.t) - minute(start)) <= 20);
      return [start, Math.round(s.s / 60), match?.shots ?? null, s.km ?? null, s.kcal ?? null, s.hr ?? null];
    });
}
