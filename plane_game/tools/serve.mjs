// Tiny web server for development. The multiplayer server will grow from this file.
import http from 'node:http'; import { readFile } from 'node:fs/promises'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), port = process.env.PORT || 8080;
const type = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.png': 'image/png' };
http.createServer(async (q, r) => {
  const file = path.join(root, path.normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)).replace(/[\\/]$/, '/index.html'));
  if (!file.startsWith(root + path.sep)) { r.writeHead(403).end(); return; }
  try { const b = await readFile(file); r.writeHead(200, { 'content-type': type[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' }).end(b); } catch { r.writeHead(404).end('Not found'); }
}).listen(port, () => console.log(`Plane Game: http://localhost:${port}`));
