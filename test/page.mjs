// A summary with only the parts a test cares about, and the page's sums over it.
import { page } from '../tools/page.mjs';

export { page };
export function summary({ end = '2026-12-22', days = 60, sessions = [], col = {}, sources = [], ...more } = {}) {
  const start = page.isoOf(page.dn(end) - days + 1);
  return {
    v: 1,
    pulled: end + 'T17:00:00Z',
    start,
    end,
    age: 30,
    height: null,
    counts: {},
    col,
    seg: {},
    sessions,
    curve: {},
    sources,
    ...more,
  };
}
export const look = (data, set = {}, swing, fill) => page.derive(data, { ...page.BLANK, ...set }, swing, fill);
