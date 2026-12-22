// The dashboard's own saved documents, one at a time: /api/doc?n=settings
import { gate, reply } from '../lib/gate.mjs';
import { store } from '../lib/store.mjs';

const NAMES = /^(settings|summary|brief|hist|swing|live-days|live-workouts|ticks-\d{4}-\d\d|part-[a-z0-9]{1,12}-\d{1,3})$/;
const named = work =>
  gate(async request => {
    const name = new URL(request.url).searchParams.get('n') ?? '';
    return NAMES.test(name) ? work(name, request) : reply(400, { error: 'no such document' });
  });

export const GET = named(async name => {
  const found = await store.read(name);
  return reply(200, found ? found.value : null);
});
export const PUT = named(async (name, request) => {
  await store.write(name, await request.json());
  return reply(200, { ok: true });
});
export const DELETE = named(async name => {
  await store.remove(name);
  return reply(200, { ok: true });
});
