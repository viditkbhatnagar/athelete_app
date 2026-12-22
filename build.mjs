// Puts the page together: one index.html from src/, the replay's 3D code as one file, plus everything in public/, into dist/.
import { cpSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { verdict } from './src/replay/verdict.js';

const at = path => new URL(path, import.meta.url);
const read = name => readFileSync(at(`src/${name}`), 'utf8').trimEnd();

const reader = read('reader.js');
const app = `const COACH = ${JSON.stringify(verdict())};\n\n${[
  'core.js',
  'charts.js',
  'relive.js',
  'screens.js',
  'tennis.js',
  'fill.js',
  'filters.js',
  'periods.js',
  'tables.js',
  'pickup.js',
  'app.js',
]
  .map(read)
  .join('\n\n')}`;
for (const [name, code] of Object.entries({ reader, app })) {
  if (/<\/script|<!--/i.test(code)) throw new Error(`${name}: this text would close the page's script tag early`);
}

const page = read('page.html')
  .replace('/*STYLE*/', () => read('style.css'))
  .replace('/*READER*/', () => reader)
  .replace('/*APP*/', () => app);

rmSync(at('dist'), { recursive: true, force: true });
mkdirSync(at('dist'));
cpSync(at('public'), at('dist'), { recursive: true });
writeFileSync(at('dist/index.html'), page + '\n');
/* the replay is only fetched when someone opens a session */
await build({
  entryPoints: [fileURLToPath(at('src/replay/main.js'))],
  outfile: fileURLToPath(at('dist/replay/replay.js')),
  bundle: true,
  minify: true,
  format: 'iife',
  target: ['safari16', 'chrome110', 'firefox115'],
  loader: { '.css': 'text' },
  legalComments: 'inline',
  logLevel: 'warning',
});
const kb = n => `${Math.round(n / 1024)} KB`;
console.log(`dist/index.html, ${kb(Buffer.byteLength(page))}. dist/replay/replay.js, ${kb(statSync(at('dist/replay/replay.js')).size)}`);
