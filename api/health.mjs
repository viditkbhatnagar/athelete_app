// The iPhone sends new numbers here a few times a day. It always sends the last seven days, so a missed run mends itself.
import { gate, reply } from '../lib/gate.mjs';
import { addDays, addWorkouts, intake } from '../lib/intake.mjs';
import { update } from '../lib/store.mjs';

export const POST = gate(async request => {
  const fresh = intake(await request.json()),
    days = Object.keys(fresh.days).length,
    at = Date.now();
  if (days) await update('live-days', old => addDays(old, fresh.days, at));
  if (fresh.list.length) await update('live-workouts', old => addWorkouts(old, fresh, at));
  return reply(200, { days, workouts: fresh.list.length });
});
