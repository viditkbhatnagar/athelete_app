// Puts the page together: one index.html from src/, plus everything in public/, into dist/. No dependencies.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

const at = path => new URL(path, import.meta.url);
const read = name => readFileSync(at(`src/${name}`), 'utf8').trimEnd();

const reader = read('reader.js');
const app = ['core.js', 'charts.js', 'screens.js', 'tennis.js', 'fill.js', 'filters.js', 'periods.js', 'tables.js', 'pickup.js', 'app.js']
  .map(read)
  .join('\n\n');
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
console.log(`dist/index.html, ${Math.round(Buffer.byteLength(page) / 1024)} KB`);
