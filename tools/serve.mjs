// A small server for looking at dist/ on this computer, with the same headers Vercel sends. It also answers /api/ if DASHBOARD_KEY
// and STORE_DIR (a folder to use as the private store) are set.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../dist', import.meta.url));
const types = {
  '.html': 'text/html; charset=utf-8',
  '.json': 'application/json',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.js': 'text/javascript',
  '.bin': 'application/octet-stream',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webmanifest': 'application/manifest+json',
};
const port = Number(process.env.PORT) || 4173;
const { headers } = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
const everywhere = Object.fromEntries(headers.find(h => h.source === '/(.*)').headers.map(h => [h.key, h.value]));

async function api(name, req, res) {
  const work = (await import(`../api/${name}.mjs`).catch(() => ({})))[req.method];
  if (!work) return res.writeHead(404).end();
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const answer = await work(
    new Request(`http://localhost${req.url}`, {
      method: req.method,
      headers: req.headers,
      body: chunks.length ? Buffer.concat(chunks) : undefined,
    }),
  );
  res.writeHead(answer.status, { ...everywhere, ...Object.fromEntries(answer.headers) }).end(Buffer.from(await answer.arrayBuffer()));
}

createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
  const [, name] = /^\/api\/([a-z]+)$/.exec(path) ?? [];
  if (name) return api(name, req, res);
  const file = normalize(join(root, path.endsWith('/') ? path + 'index.html' : path));
  try {
    if (!file.startsWith(root + sep)) throw new Error('outside dist');
    const body = await readFile(file);
    res.writeHead(200, { ...everywhere, 'content-type': types[extname(file)] ?? 'application/octet-stream' }).end(body);
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain' }).end('Not found');
  }
}).listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}`));
