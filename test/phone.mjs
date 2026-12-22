// Made-up numbers in the shape Health Auto Export sends them.
export const metric = (name, units, ...data) => ({ name, units, data: data.map(([date, qty]) => ({ date, qty })) });
const beat = (m, Avg) => ({
  date: `2026-12-23 19:${String(5 + m).padStart(2, '0')}:00 +0530`,
  Min: Avg - 4,
  Avg,
  Max: Avg + 6,
  units: 'bpm',
  source: 'Somebody’s Apple Watch',
});
export const court = {
  ...{
    id: 'A1',
    name: 'Tennis',
    start: '2026-12-23 19:05:00 +0530',
    end: '2026-12-23 20:41:00 +0530',
    duration: 5700,
    location: 'Outdoor',
  },
  ...{ activeEnergyBurned: { qty: 3347.2, units: 'kJ' }, distance: { qty: 2, units: 'mi' }, avgHeartRate: { qty: 131.4, units: 'bpm' } },
  heartRateData: Array.from({ length: 50 }, (_, i) => beat(i, 120 + (i % 5) * 4)),
  route: [{ latitude: 1.5, longitude: 2.5 }],
};
export const sent = {
  data: {
    metrics: [
      metric('step_count', 'count', ['2026-12-22 00:00:00 +0530', 8000.4], ['2026-12-23 00:00:00 +0530', 9100]),
      metric('active_energy', 'kJ', ['2026-12-23 00:00:00 +0530', 4184]),
      metric('weight_body_mass', 'lb', ['2026-12-23 07:00:00 +0530', 165.35]),
      metric('blood_oxygen_saturation', '%', ['2026-12-23 00:00:00 +0530', 0.97]),
      metric('blood_glucose', 'mg/dL', ['2026-12-23 00:00:00 +0530', 90]),
      {
        name: 'sleep_analysis',
        units: 'hr',
        data: [
          {
            ...{ date: '2026-12-23 00:00:00 +0530', totalSleep: 7, core: 4, deep: 1, rem: 2, awake: 0.25 },
            ...{ sleepStart: '2026-12-22 23:30:00 +0530', sleepEnd: '2026-12-23 06:45:00 +0530' },
          },
        ],
      },
    ],
    workouts: [court],
  },
};
