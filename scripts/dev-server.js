// Server local: DATABASE_URL=postgres://... node scripts/dev-server.js  (hoặc dùng biến SUPABASE_*)
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { createHandler } from '../lib/app.js';
import { supabaseDb } from '../lib/db.js';
import { localDb } from './local-db.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
const env = { ...process.env };
if (env.DATABASE_URL) env.SESSION_SECRET ||= 'local-dev-only';
const api = createHandler({ db: env.DATABASE_URL ? localDb(env.DATABASE_URL) : supabaseDb(env), env });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };
const csp = JSON.parse(await readFile(new URL('../vercel.json', import.meta.url))).headers[0].headers;

createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://x');
  if (pathname === '/api') {
    let raw = '';
    for await (const chunk of req) { raw += chunk; if (raw.length > 100000) return req.destroy(); }
    req.body = raw;
    return api(req, res);
  }
  const file = path.join(root, pathname === '/' ? 'index.html' : path.normalize(pathname));
  try {
    if (!file.startsWith(root)) throw new Error('out');
    const data = await readFile(file);
    for (const h of csp) res.setHeader(h.key, h.value);
    res.setHeader('content-type', `${types[path.extname(file)] || 'application/octet-stream'}; charset=utf-8`);
    res.end(data);
  } catch { res.statusCode = 404; res.end('Not found'); }
}).listen(process.env.PORT || 3000, () => console.log(`http://localhost:${process.env.PORT || 3000}`));
