// Loads the page's own code without a browser, so its sums can be tested.
import fs from 'node:fs';
import vm from 'node:vm';

const files = ['core.js', 'screens.js', 'tennis.js'];
const code = files.map(f => fs.readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8')).join('\n');
const names = ['BLANK', 'S', 'derive', 'dn', 'effort', 'isoOf', 'joinSwing', 'mergeSwing', 'perHour', 'readSwing', 'travels'];
const context = vm.createContext({ document: {}, window: {}, console, setTimeout, matchMedia: () => ({}) });
vm.runInContext(`${code}\nglobalThis.page = { ${names.join(', ')} };`, context);
export const page = context.page;

/* a summary with only the parts a test cares about */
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
export const look = (data, set = {}, swing) => page.derive(data, { ...page.BLANK, ...set }, swing);
