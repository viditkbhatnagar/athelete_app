// Tennis sessions that arrived after public/tennis.json was made, for the page anyone can open. Tennis and nothing else.
import { reply } from '../lib/gate.mjs';
import { publicRows } from '../lib/intake.mjs';
import { store } from '../lib/store.mjs';

export async function GET() {
  const nothing = { at: 0, sessions: [] };
  if (!process.env.DASHBOARD_KEY) return reply(200, nothing);
  try {
    const [workouts, swing, settings] = await Promise.all(['live-workouts', 'swing', 'settings'].map(n => store.read(n))),
      open = workouts && settings?.value.open !== false;
    return reply(200, open ? { at: workouts.value.at, sessions: publicRows(workouts.value, swing?.value) } : nothing, {
      'Cache-Control': 'public, max-age=0, s-maxage=3600, stale-while-revalidate=86400',
    });
  } catch (error) {
    console.error(error.name);
    return reply(200, nothing);
  }
}
