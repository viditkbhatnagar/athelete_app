/* ===== tables to take away, for a spreadsheet or a model ===== */
const csv = (names, rows) =>
  [names, ...rows].map(r => r.map(v => (/[,"]/.test((v ??= '')) ? `"${String(v).replace(/"/g, '""')}"` : v)).join()).join('\n') + '\n';

/* Sessions, one a row. The source column says which rows were recorded; a model should learn from those alone, because the estimated
   rows were made from them. */
function sessionsCsv(list) {
  const line = s => [
    ...[s.d, clock(s.at), s.nm, Math.round(s.min), s.shots, s.km, s.kcal, s.hr],
    s.est ? 'estimated' : s.sv ? 'recorded, SwingVision' : 'recorded, Apple Watch',
    s.est && s.doubt ? 'yes' : '',
  ];
  return csv(['date', 'start', 'sport', 'minutes', 'shots', 'km', 'kcal', 'heart_rate', 'source', 'watch_disagrees'], list.map(line));
}

/* One row for every day: what was measured that day, next to the training. Empty means not measured. */
const DAY_COLS = [
  ['asleep', 'sleep_minutes'],
  ['deep', 'deep_minutes'],
  ['rem', 'rem_minutes'],
  ['core', 'core_minutes'],
  ['awake', 'awake_minutes'],
  ['bed', 'asleep_at', clock],
  ['wake', 'awake_at', clock],
  ['hrv', 'hrv_ms'],
  ['rhr', 'resting_heart_rate'],
  ['whr', 'walking_heart_rate'],
  ['hrr', 'heart_rate_recovery'],
  ['vo2', 'vo2_max'],
  ['resp', 'respiratory_rate'],
  ['spo2', 'blood_oxygen'],
  ['weight', 'weight_kg'],
  ['steps', 'steps'],
  ['dist', 'distance_km'],
  ['flights', 'flights'],
  ['move', 'active_kcal'],
  ['ex', 'exercise_minutes'],
  ['stand', 'stand_hours'],
  ['light', 'daylight_minutes'],
];
function daysCsv(D) {
  const cols = DAY_COLS.filter(c => D.has(c[0])),
    before = D.began - D.s0; // no watch yet, so nothing is known about these days but tennis
  return csv(
    ['date', 'tennis_minutes', 'tennis_shots', 'tennis_source', 'training_minutes', 'training_load', ...cols.map(c => c[1])],
    D.on.map((day, i) => {
      const court = day.filter(s => s.g === 'tennis' && s.min >= 5),
        shots = sum(court.map(s => s.shots || 0));
      return [
        ...[isoOf(D.s0 + i), Math.round(sum(court.map(s => s.min))), shots || null],
        !court.length ? '' : court.some(s => s.est) ? 'estimated' : 'recorded',
        ...(i < before ? [null, null] : [Math.round(D.mins[i]), Math.round(D.load[i])]),
        ...cols.map(([key, , show]) => {
          const v = D.at(key, i);
          return v == null || !show ? v : show(v);
        }),
      ];
    }),
  );
}
