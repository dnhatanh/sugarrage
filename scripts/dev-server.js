// Small static server for local preview: npm run dev
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.mp4': 'video/mp4', '.webm': 'video/webm' };
const csp = JSON.parse(await readFile(new URL('../vercel.json', import.meta.url))).headers[0].headers;
const port = process.env.PORT || 3000;

createServer(async (req, res) => {
  const { pathname } = new URL(req.url, 'http://x');
  const file = path.join(root, pathname === '/' ? 'index.html' : path.normalize(pathname));
  try {
    if (!file.startsWith(root)) throw new Error('outside');
    const data = await readFile(file);
    for (const h of csp) res.setHeader(h.key, h.value);
    res.setHeader('content-type', types[path.extname(file)] || 'application/octet-stream');
    res.end(data);
  } catch { res.statusCode = 404; res.end('Not found'); }
}).listen(port, () => console.log(`http://localhost:${port}`));
