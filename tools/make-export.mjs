// Writes a realistic, entirely made-up Apple Health export, and returns the values a reader must recover from it.
// Nobody's data is in here: every number comes from the seeded generator below, and the routes circle a public park.
import fs from 'node:fs';

export function makeExport(out, { days: DAYS = 520, end: END = '2026-12-22', cut = false, owner = 'Test’s ' } = {}) {
  let seed = 7;
  const R = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    },
    G = () => {
      let u = 0;
      for (let i = 0; i < 6; i++) u += R();
      return (u - 3) / 0.7071;
    };
  const OFF = 19800; // +0530
  const pad = n => String(n).padStart(2, '0');
  const st = t => {
    const d = new Date((t + OFF) * 1000);
    return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())} +0530`;
  };
  const endDay = Date.parse(END + 'T00:00:00Z') / 864e5,
    d0 = endDay - DAYS + 1,
    at = (day, sec) => day * 86400 + sec - OFF;
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(out + '/workout-routes', { recursive: true });
  const W = owner + 'Apple\u00a0Watch',
    P = owner + 'iPhone';
  const WD =
      '&lt;&lt;HKDevice: 0x30143c2d0&gt;, name:Apple Watch, manufacturer:Apple Inc., model:Watch, hardware:Watch7,3, software:12.1&gt;',
    PD = '&lt;&lt;HKDevice: 0x30143a111&gt;, name:iPhone, manufacturer:Apple Inc., model:iPhone, hardware:iPhone16,1, software:27.1&gt;';
  const CUT = cut ? at(endDay, 63000) : Infinity;
  const by = {};
  const rec = (type, unit, s, e, v, o = {}) => {
    if (e > CUT) return;
    const src = o.src || W,
      dev = o.dev === undefined ? (src === W ? WD : src === P ? PD : '') : o.dev;
    (by[type] = by[type] || []).push(
      ` <Record type="${type}" sourceName="${src}" sourceVersion="${src === W ? '12.1' : '27.1'}"${dev ? ` device="${dev}"` : ''}${unit ? ` unit="${unit}"` : ''} creationDate="${st(e + 5)}" startDate="${st(s)}" endDate="${st(e)}" value="${v}"` +
        (o.kids ? `>\n${o.kids}\n </Record>` : '/>'),
    );
  };
  const Q = 'HKQuantityTypeIdentifier',
    C = 'HKCategoryTypeIdentifier';
  const truth = { steps: {}, sleep: {}, workouts: [], rhr: {}, hrv: {}, move: {} },
    wk = [],
    sums = [];
  const plan = [
    // by weekday, 0=Mon
    { k: 'run', km: 6.2, pace: 345, hr: 148 },
    { k: 'strength', min: 52, hr: 112 },
    { k: 'run', km: 8.1, pace: 322, hr: 158 },
    { k: 'tennis', min: 85, hr: 136 },
    { k: 'strength', min: 55, hr: 115 },
    { k: 'run', km: 13.5, pace: 356, hr: 146 },
    { k: 'ride', km: 31, pace: 140, hr: 134 },
  ];
  const shape = k => {
    const a = [];
    for (let i = 0; i < 5; i++) a.push([(R() * 0.28) / (i + 1), R() * 6.28]);
    return th => {
      let r = 1;
      a.forEach(([m, p], i) => (r += m * Math.cos((i + 2) * th + p)));
      return r;
    };
  };
  const loops = [shape(), shape(), shape(), shape()];
  for (let i = 0; i < DAYS; i++) {
    const day = d0 + i,
      wd = (day + 3) % 7,
      f = i / DAYS,
      ds = new Date(day * 864e5).toISOString().slice(0, 10);
    // --- night before
    const bed = at(day, -600 + G() * 1500 + (wd >= 5 ? 2400 : 0)),
      short = R() < 0.12;
    let t = bed + 600,
      asleep = 0,
      tot = { 3: 0, 2: 0, 4: 0, 1: 0 };
    const endS = bed + 600 + (short ? 5.2 : 7.3 + G() * 0.55) * 3600;
    rec(C + 'SleepAnalysis', '', bed, endS + 240, 'HKCategoryValueSleepAnalysisInBed', { src: P, dev: '' });
    if (R() > 0.03) {
      let cyc = 0;
      while (t < endS - 600) {
        const deep = Math.max(300, (2700 - cyc * 620) * (0.8 + R() * 0.4)),
          rem = Math.min(2700, (500 + cyc * 520) * (0.8 + R() * 0.4)),
          core = 2000 + R() * 1200;
        for (const [s, l] of [
          [2, core * 0.55],
          [3, deep],
          [2, core * 0.45],
          [4, rem],
          [1, R() < 0.55 ? 60 + R() * 420 : 0],
        ]) {
          let L = Math.round(l / 30) * 30;
          if (L < 30) continue;
          L = Math.min(L, endS - t);
          if (L <= 0) break;
          rec(
            C + 'SleepAnalysis',
            '',
            t,
            t + L,
            'HKCategoryValueSleepAnalysis' + { 2: 'AsleepCore', 3: 'AsleepDeep', 4: 'AsleepREM', 1: 'Awake' }[s],
            { kids: '  <MetadataEntry key="HKTimeZone" value="Asia/Kolkata"/>' },
          );
          tot[s] += L;
          if (s > 1) asleep += L;
          t += L;
        }
        cyc++;
      }
      truth.sleep[ds] = { asleep: Math.round(asleep / 60), deep: Math.round(tot[3] / 60), rem: Math.round(tot[4] / 60) };
    }
    const sh = asleep ? asleep / 3600 : 7,
      tired = (7 - sh) * 2.2;
    // --- vitals
    const hrvBase = 44 + f * 8,
      rhrBase = 60 - f * 5,
      bad = i % 61 > 54 ? 1 : 0;
    let hs = 0,
      hn = 0;
    for (let k = 0; k < 6; k++) {
      const v = Math.max(14, hrvBase - tired * 1.6 - bad * 11 + G() * 7);
      const tt = at(day, k * 3600 + 1800 + R() * 900);
      const vv = +v.toFixed(4);
      hs += vv;
      hn++;
      rec(Q + 'HeartRateVariabilitySDNN', 'ms', tt, tt + 60, vv, {
        kids: '  <HeartRateVariabilityMetadataList>\n   <InstantaneousBeatsPerMinute bpm="61" time="1:12:44.10 AM"/>\n   <InstantaneousBeatsPerMinute bpm="63" time="1:12:45.07 AM"/>\n  </HeartRateVariabilityMetadataList>',
      });
    }
    truth.hrv[ds] = hs / hn;
    const rhr = Math.round(rhrBase + tired * 0.7 + bad * 5 + G() * 1.4);
    rec(Q + 'RestingHeartRate', 'count/min', at(day, 60), at(day, 43000), rhr);
    truth.rhr[ds] = rhr;
    rec(Q + 'RespiratoryRate', 'count/min', at(day, 7200), at(day, 7260), (14.6 + G() * 0.5 + bad * 0.9).toFixed(1));
    rec(Q + 'OxygenSaturation', '%', at(day, 9000), at(day, 9015), (0.965 + G() * 0.006).toFixed(2));
    if (R() > 0.05)
      rec(Q + 'AppleSleepingWristTemperature', 'degC', at(day, -600), at(day, 24000), (35.4 + G() * 0.16 + bad * 0.45).toFixed(3));
    if (i % 6 === 0)
      rec(Q + 'BodyMass', 'kg', at(day, 25500), at(day, 25500), (76.8 - f * 3.1 + G() * 0.35).toFixed(1), { src: 'Scale', dev: '' });
    rec(Q + 'WalkingHeartRateAverage', 'count/min', at(day, 30000), at(day, 60000), Math.round(98 - f * 6 + G() * 3));
    // --- all-day heart rate (written after training is known, below)
    const busy = [];
    const allDay = () => {
      for (let k = 0; k < 288; k++) {
        const s = k * 300 + R() * 120;
        if (busy.some(([a, b]) => at(day, s) > a - 60 && at(day, s) < b + 60)) continue;
        const hr = (s < 25000 ? rhr - 4 : rhr + 14 + 10 * Math.sin(s / 9000)) + G() * 4;
        rec(Q + 'HeartRate', 'count/min', at(day, s), at(day, s), Math.max(42, Math.round(hr)), {
          kids: '  <MetadataEntry key="HKMetadataKeyHeartRateMotionContext" value="0"/>',
        });
      }
    };
    // --- steps on watch and phone at once
    let steps = 0;
    const base = 5200 + R() * 4200;
    const walkAbout = () => {
      for (let h = 7; h < 22; h++) {
        const v = Math.round((base / 15) * (0.4 + R() * 1.2)),
          s = at(day, h * 3600 + Math.floor(R() * 6) * 300);
        if (busy.some(([a, b]) => s + 290 > a && s < b)) continue;
        const vv = v;
        steps += vv;
        rec(Q + 'StepCount', 'count', s, s + 290, vv);
        if (R() < 0.7) rec(Q + 'StepCount', 'count', s + 10, s + 280, Math.round(vv * 0.93), { src: P });
        rec(Q + 'DistanceWalkingRunning', 'km', s, s + 290, (vv * 0.00074).toFixed(5));
      }
    };
    rec(Q + 'FlightsClimbed', 'count', at(day, 40000), at(day, 40200), Math.round(R() * 6), { src: P });
    // --- training
    let ex = 18 + R() * 10,
      move = (cut && i === DAYS - 1 ? 0.72 : 1) * (380 + R() * 120);
    const p = plan[wd],
      skip = cut && i > DAYS - 24 ? i === DAYS - 1 || i === DAYS - 8 : R() < 0.16 + (i % 61 > 54 ? 0.5 : 0);
    if (!skip) {
      const grow = 0.82 + f * 0.32,
        wave = 0.9 + 0.2 * Math.sin(i / 9),
        s0 = at(day, wd >= 5 ? 23400 : p.k === 'strength' ? 66600 : p.k === 'tennis' ? 68400 : 23000) + Math.round(R() * 1500);
      let dur,
        km = 0;
      if (p.km) {
        km = +(p.km * grow * wave * (0.93 + R() * 0.14)).toFixed(3);
        dur = Math.round(km * p.pace * (1.03 - f * 0.07) * (0.98 + R() * 0.04));
      } else dur = Math.round(p.min * 60 * (0.85 + R() * 0.3));
      const e0 = s0 + dur;
      busy.push([s0, e0]);
      const type = { run: 'Running', strength: 'TraditionalStrengthTraining', tennis: 'Tennis', ride: 'Cycling' }[p.k],
        indoor = !p.km || R() < 0.12;
      let hsum = 0,
        hmax = 0,
        hc = 0,
        hmin = 250;
      const tgt = p.hr - f * 5;
      for (let s = 0; s < dur; s += 5) {
        const x = s / dur;
        let h =
          tgt * (1 - 0.34 * Math.exp(-s / 110)) +
          x * (p.km ? 7 : 2) +
          G() * 2.1 +
          (p.k === 'strength' ? 18 * Math.sin(s / 95) : p.k === 'tennis' ? 13 * Math.sin(s / 140) : 4 * Math.sin(s / 260));
        if (p.k === 'run' && wd === 2 && x > 0.25 && x < 0.8) h += s % 420 < 240 ? 13 : -7;
        h = Math.round(h);
        rec(Q + 'HeartRate', 'count/min', s0 + s, s0 + s, h, {
          kids: '  <MetadataEntry key="HKMetadataKeyHeartRateMotionContext" value="2"/>',
        });
        hsum += h;
        hc++;
        hmax = Math.max(hmax, h);
        hmin = Math.min(hmin, h);
      }
      let dist = 0;
      if (km) {
        const prof = [];
        let sum = 0;
        for (let s = 0; s < dur; s += 8) {
          const x = s / dur;
          let v = 1 + 0.05 * Math.sin(s / 310) - 0.05 * x + G() * 0.03;
          if (p.k === 'run' && wd === 2 && x > 0.25 && x < 0.8) v *= s % 420 < 240 ? 1.16 : 0.86;
          v *= Math.min(8, dur - s) / 8;
          prof.push(v);
          sum += v;
        }
        prof.forEach((v, j) => {
          const m = (v / sum) * km;
          dist += m;
          rec(
            Q + (p.k === 'ride' ? 'DistanceCycling' : 'DistanceWalkingRunning'),
            'km',
            s0 + j * 8,
            Math.min(e0, s0 + j * 8 + 8),
            m.toFixed(6),
          );
        });
        if (p.k === 'run') {
          const n = Math.floor(dur / 60);
          for (let m = 0; m < n; m++) {
            const v = Math.round(164 + G() * 4);
            steps += v;
            rec(Q + 'StepCount', 'count', s0 + m * 60, s0 + m * 60 + 59, v);
          }
        }
      }
      let ref = '';
      if (km && !indoor) {
        const name = `route_${ds}_6.${pad(i % 60)}am.gpx`;
        const L = loops[wd % 4],
          lat0 = 12.9763,
          lon0 = 77.5929;
        let N = Math.floor(dur / 1);
        const pts = [];
        let per = 0,
          prev = null;
        for (let a = 0; a <= 720; a++) {
          const th = (a / 720) * 6.2832,
            r = L(th),
            x = r * Math.cos(th),
            y = r * Math.sin(th);
          if (prev) per += Math.hypot(x - prev[0], y - prev[1]);
          prev = [x, y];
        }
        const scale = (km * 1000) / per;
        let gx =
          '<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="Apple Health Export" xmlns="http://www.topografix.com/GPX/1/1">\n  <metadata>\n    <time>' +
          new Date(e0 * 1000).toISOString().slice(0, 19) +
          'Z</time>\n  </metadata>\n  <trk>\n    <name>Route</name>\n    <trkseg>\n';
        for (let s = 0; s <= N; s++) {
          const th = (s / N) * 6.2832,
            r = L(th),
            x = r * Math.cos(th) * scale,
            y = r * Math.sin(th) * scale;
          gx += `      <trkpt lon="${(lon0 + x / (111320 * Math.cos((lat0 * Math.PI) / 180))).toFixed(6)}" lat="${(lat0 + y / 110540).toFixed(6)}"><ele>${(198 + 14 * Math.sin(th * 2 + wd) + 6 * Math.sin(th * 5)).toFixed(6)}</ele><time>${new Date((s0 + s) * 1000).toISOString().slice(0, 19)}Z</time><extensions><speed>${((km * 1000) / dur).toFixed(6)}</speed><course>90.0</course><hAcc>2.1</hAcc><vAcc>1.9</vAcc></extensions></trkpt>\n`;
        }
        fs.writeFileSync(out + '/workout-routes/' + name, gx + '    </trkseg>\n  </trk>\n</gpx>\n');
        ref = `  <WorkoutRoute sourceName="${W}" sourceVersion="12.1" device="${WD}" creationDate="${st(e0)}" startDate="${st(s0)}" endDate="${st(e0)}">\n   <MetadataEntry key="HKMetadataKeySyncVersion" value="2"/>\n   <FileReference path="/workout-routes/${name}"/>\n  </WorkoutRoute>\n`;
      }
      const kc = Math.round((dur / 60) * (p.k === 'run' ? 11.2 : p.k === 'ride' ? 8.1 : p.k === 'tennis' ? 7.4 : 6)),
        avg = hsum / hc;
      const sts = (ty, a) => `<WorkoutStatistics type="${Q + ty}" startDate="${st(s0)}" endDate="${st(e0)}" ${a}/>`;
      const stats = [
        sts('ActiveEnergyBurned', `sum="${kc}" unit="kcal"`),
        sts('HeartRate', `average="${avg.toFixed(3)}" minimum="${hmin}" maximum="${hmax}" unit="count/min"`),
      ];
      if (km) stats.push(sts(p.k === 'ride' ? 'DistanceCycling' : 'DistanceWalkingRunning', `sum="${dist.toFixed(5)}" unit="km"`));
      if (p.k === 'run') {
        stats.push(sts('RunningPower', `average="${(228 + f * 14).toFixed(1)}" minimum="120" maximum="330" unit="W"`));
        stats.push(sts('RunningStrideLength', `average="${(1.02 + f * 0.05).toFixed(3)}" minimum="0.6" maximum="1.4" unit="m"`));
        stats.push(sts('StepCount', `sum="${Math.round((dur / 60) * 164)}" unit="count"`));
      }
      wk.push(
        ` <Workout workoutActivityType="HKWorkoutActivityType${type}" duration="${(dur / 60).toFixed(6)}" durationUnit="min" sourceName="${W}" sourceVersion="12.1" device="${WD}" creationDate="${st(e0 + 4)}" startDate="${st(s0)}" endDate="${st(e0)}">\n  <MetadataEntry key="HKIndoorWorkout" value="${indoor ? 1 : 0}"/>\n  <MetadataEntry key="HKTimeZone" value="Asia/Kolkata"/>\n  <MetadataEntry key="HKAverageMETs" value="9.1 kcal/hr·kg"/>\n${km && !indoor ? `  <MetadataEntry key="HKElevationAscended" value="${Math.round(4200 + R() * 1500)} cm"/>\n  <MetadataEntry key="HKWeatherTemperature" value="64 degF"/>\n` : ''}  <WorkoutEvent type="HKWorkoutEventTypeSegment" date="${st(s0)}" duration="5" durationUnit="min"/>\n  <WorkoutActivity uuid="A" startDate="${st(s0)}" endDate="${st(e0)}" duration="${(dur / 60).toFixed(4)}" durationUnit="min">\n   ${stats.join('\n   ')}\n  </WorkoutActivity>\n  ${stats.join('\n  ')}\n${ref} </Workout>`,
      );
      rec(
        Q + (R() < 0.5 ? 'WorkoutEffortScore' : 'EstimatedWorkoutEffortScore'),
        'appleEffortScore',
        s0,
        e0,
        { run: wd === 2 ? 8 : 6, strength: 6, tennis: 6, ride: 5 }[p.k],
        { src: 'Fitness', dev: '' },
      );
      if (p.k === 'run' && R() < 0.3)
        wk.push(
          ` <Workout workoutActivityType="HKWorkoutActivityTypeRunning" duration="${(dur / 60).toFixed(6)}" durationUnit="min" totalDistance="${dist.toFixed(3)}" totalDistanceUnit="km" sourceName="Strava" sourceVersion="4" creationDate="${st(e0 + 90)}" startDate="${st(s0 + 3)}" endDate="${st(e0 - 2)}"/>`,
        );
      if (p.k === 'run' && !indoor && R() < 0.6) rec(Q + 'VO2Max', 'mL/min·kg', e0, e0, (42.4 + f * 4.1 + G() * 0.35).toFixed(2));
      if (p.km) rec(Q + 'HeartRateRecoveryOneMinute', 'count/min', e0 + 60, e0 + 60, Math.round(24 + f * 7 + G() * 3));
      ex += (dur / 60) * 0.95;
      move += kc;
      truth.workouts.push({ ds, k: p.k, dur, km: +dist.toFixed(3), avg: +avg.toFixed(1), hmax, route: !!ref });
    }
    allDay();
    walkAbout();
    truth.steps[ds] = steps;
    truth.move[ds] = +move.toFixed(1);
    sums.push(
      ` <ActivitySummary dateComponents="${ds}" activeEnergyBurned="${move.toFixed(3)}" activeEnergyBurnedGoal="520" activeEnergyBurnedUnit="kcal" appleMoveTime="0" appleMoveTimeGoal="0" appleExerciseTime="${Math.round(ex)}" appleExerciseTimeGoal="30" appleStandHours="${Math.round(9 + R() * 5)}" appleStandHoursGoal="12"/>`,
    );
    // --- food for the last 40 days, as an app would write it: a Food correlation AND the same records at top level
    if (DAYS - i <= 40) {
      [
        ['DietaryProtein', 'g', 118 + G() * 18],
        ['DietaryCarbohydrates', 'g', 235 + G() * 30],
        ['DietaryFatTotal', 'g', 66 + G() * 9],
        ['DietaryEnergyConsumed', 'kcal', 2150 + G() * 170],
      ].forEach(([n, u, v]) => {
        for (const s of [0.3, 0.4, 0.3]) rec(Q + n, u, at(day, 28800), at(day, 28800), (v * s).toFixed(2), { src: 'Food app', dev: '' });
      });
    }
  }
  const order = Object.keys(by).sort();
  const fd = fs.openSync(out + '/export.xml', 'w');
  const w = s => fs.writeSync(fd, s);
  w(
    `<?xml version="1.0" encoding="UTF-8"?>\n<!DOCTYPE HealthData [\n<!-- HealthKit Export Version: 14 -->\n<!ELEMENT HealthData (ExportDate,Me,(Record|Correlation|Workout|ActivitySummary|ClinicalRecord|Audiogram|VisionPrescription)*)>\n<!ATTLIST HealthData\n  locale CDATA #REQUIRED\n>\n<!-- Note: Any Records that appear as children of a correlation also appear as top-level records in this document. -->\n]>\n<HealthData locale="en_IN">\n <ExportDate value="${st(at(endDay, 63000))}"/>\n <Me HKCharacteristicTypeIdentifierDateOfBirth="1996-05-14" HKCharacteristicTypeIdentifierBiologicalSex="HKBiologicalSexNotSet" HKCharacteristicTypeIdentifierBloodType="HKBloodTypeNotSet" HKCharacteristicTypeIdentifierFitzpatrickSkinType="HKFitzpatrickSkinTypeNotSet"/>\n <Record type="HKQuantityTypeIdentifierHeight" sourceName="Health" unit="cm" creationDate="${st(at(d0, 100))}" startDate="${st(at(d0, 100))}" endDate="${st(at(d0, 100))}" value="176"/>\n`,
  );
  for (const k of order) {
    const a = by[k];
    for (let i = 0; i < a.length; i += 2000) w(a.slice(i, i + 2000).join('\n') + '\n');
  }
  const pr = by[Q + 'DietaryProtein'];
  if (pr)
    w(
      ` <Correlation type="HKCorrelationTypeIdentifierFood" sourceName="Food app" sourceVersion="1" creationDate="${st(at(endDay, 30000))}" startDate="${st(at(endDay, 28800))}" endDate="${st(at(endDay, 28800))}">\n  <MetadataEntry key="HKFoodType" value="Breakfast"/>\n ${pr[pr.length - 1]}\n </Correlation>\n`,
    );
  w(wk.join('\n') + '\n' + sums.join('\n') + '\n</HealthData>\n');
  fs.closeSync(fd);
  fs.writeFileSync(out + '/export_cda.xml', '<?xml version="1.0"?>\n<ClinicalDocument/>\n');
  return truth;
}
