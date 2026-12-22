// Runs the page's own sums outside a browser, for the tests and for make-tennis.mjs.
import fs from 'node:fs';
import vm from 'node:vm';

const files = ['core.js', 'relive.js', 'screens.js', 'tennis.js', 'fill.js', 'filters.js', 'periods.js', 'tables.js', 'pickup.js'];
const code = 'const COACH = null;\n' + files.map(f => fs.readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8')).join('\n');
const names = [
  'BLANK',
  'buckets',
  'S',
  'daysCsv',
  'derive',
  'dn',
  'effort',
  'fillGaps',
  'isoOf',
  'joinSwing',
  'matching',
  'mergeSwing',
  'onCourt',
  'perHour',
  'readSwing',
  'canPlay',
  'toReplay',
  'sessionsCsv',
  'spanBefore',
  'spanOf',
  'travels',
  'withLive',
];
const context = vm.createContext({ document: { addEventListener() {} }, window: {}, console, setTimeout, matchMedia: () => ({}) });
vm.runInContext(`${code}\nglobalThis.page = { ${names.join(', ')} };`, context);

export const page = context.page;
