// Run this with "npm start". It serves the game and hosts the shared world.
import http from 'node:http'; import os from 'node:os'; import path from 'node:path'; import { gzipSync } from 'node:zlib'; import { readFile, stat } from 'node:fs/promises'; import { fileURLToPath } from 'node:url'; import { WebSocketServer } from 'ws';
import { Room, LIMITS } from './room.mjs'; import { PROTOCOL } from '../src/net/wire.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), TYPE = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8' };
const OPEN = /^\/(index\.html|play\.html|(src|vendor)\/[\w./-]+\.js)$/; // only the game's own files can be downloaded
export async function start(port = 0) {
  const homes = JSON.parse(await readFile(path.join(root, 'server/vehicles.json'), 'utf8')), sites = JSON.parse(await readFile(path.join(root, 'server/sites.json'), 'utf8')), rooms = new Map(), cache = new Map(), room = (n) => { let r = rooms.get(n); if (!r) { if (rooms.size >= 10) return null; r = new Room(n, homes, sites); rooms.set(n, r); } return r; };
  room('main');
  const server = http.createServer(async (q, r) => {
    let p = '/'; try { p = decodeURIComponent(new URL(q.url, 'http://x').pathname); } catch { /* odd address: treat as the front page */ } if (p === '/') p = '/index.html';
    if (p === '/status') return r.writeHead(200, { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'cache-control': 'no-store' }).end(JSON.stringify({ game: 'plane_game', v: PROTOCOL, players: [...rooms.values()].reduce((a, x) => a + x.people.size, 0), max: LIMITS.players }));
    if (!OPEN.test(p) || p.includes('..')) return r.writeHead(404).end('Not found');
    try {
      const f = path.join(root, p), tag = `"${(await stat(f)).mtimeMs}"`; if (q.headers['if-none-match'] === tag) return r.writeHead(304).end(); let c = cache.get(p); if (c?.tag !== tag) cache.set(p, c = { tag, gz: gzipSync(await readFile(f)) });
      r.writeHead(200, { 'content-type': TYPE[path.extname(f)], 'content-encoding': 'gzip', etag: tag, 'cache-control': 'no-cache' }).end(c.gz);
    } catch { r.writeHead(404).end('Not found'); }
  });
  const wss = new WebSocketServer({ server, path: '/world', maxPayload: 131072, perMessageDeflate: false });
  wss.on('connection', (ws) => {
    let me = null, where = null, budget = 80; const refill = setInterval(() => { budget = 80; }, 1000), late = setTimeout(() => !me && ws.close(4001, 'no hello'), 8000);
    ws.on('message', (data, binary) => {
      if (--budget < 0) return; // far more messages than the game ever sends
      try {
        if (binary) return void (me && where.onBinary(me, data)); if (data.length > 4096 && !(me && data.toString('latin1', 0, 12) === '{"k":"space"')) return; const m = JSON.parse(data.toString()); // only flight programs may be long
        if (!m || typeof m !== 'object') return;
        if (!me) { if (m.k !== 'hello') return; where = room(String(m.room || 'main').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 24) || 'main'); if (!where) return void ws.send('{"k":"sorry","why":"full"}'); me = where.join(ws, m); if (!me) setTimeout(() => ws.close(), 200); } else where.onText(me, m);
      } catch (e) { if (!(e instanceof SyntaxError)) console.error(e); }
    });
    ws.on('close', () => { clearInterval(refill); clearTimeout(late); if (me) where.leave(me); if (where && where.name !== 'main' && !where.people.size) rooms.delete(where.name); }); ws.on('error', () => {});
  });
  const beat = setInterval(() => { for (const r of rooms.values()) if (r.people.size) r.tick(); }, LIMITS.tick);
  await new Promise((ok, no) => { server.once('error', no); server.listen(port, ok); });
  return { port: server.address().port, rooms, stop: () => new Promise((ok) => { clearInterval(beat); for (const c of wss.clients) c.terminate(); server.close(ok); }) };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const s = await start(process.env.PORT || 8080); console.log(`Plane Game is running.\n  On this computer:        http://localhost:${s.port}`);
  if (!process.env.RENDER) for (const n of Object.values(os.networkInterfaces()).flat()) if (n.family === 'IPv4' && !n.internal) console.log(`  Friends on your Wi-Fi:   http://${n.address}:${s.port}`);
}
