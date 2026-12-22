// Every request for private data has to carry this dashboard's key. Until one is set up, there is nothing to ask for.
import { createHash, timingSafeEqual } from 'node:crypto';

/* dashes, spaces and small letters don't matter, so the key can be typed by hand */
const digest = key =>
  createHash('sha256')
    .update(key.toUpperCase().replace(/[^A-Z0-9]/g, ''))
    .digest();

export const reply = (status, body, headers) => Response.json(body, { status, headers: { 'Cache-Control': 'no-store', ...headers } });

export const gate = work => async request => {
  const key = process.env.DASHBOARD_KEY;
  if (!key) return reply(503, { error: 'not set up' });
  const given = request.headers.get('authorization')?.match(/^Bearer (.+)$/i)?.[1] ?? '';
  if (!timingSafeEqual(digest(given), digest(key))) return reply(401, { error: 'wrong key' });
  try {
    return await work(request);
  } catch (error) {
    // the message can quote the data, so only the kind of error is logged
    console.error(error.name);
    return error instanceof SyntaxError ? reply(400, { error: 'not JSON' }) : reply(500, { error: 'could not be saved or read' });
  }
};
