// 咻咻大作战服务器：同一个端口既提供网页，也提供联网对战（WebSocket）。
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { Lobby } from './rooms.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT) || 3000;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.png': 'image/png' };
// 只公开网页需要的目录，服务器代码和 .git 不会被读到
const PUBLIC = ['client', 'shared', 'vendor', 'assets'];

const server = http.createServer(async (req, res) => {
  try {
    let p = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (p === '/') p = '/index.html';
    const file = path.normalize(path.join(ROOT, p)), rel = path.relative(ROOT, file).split(path.sep);
    const ok = p === '/index.html' || (PUBLIC.includes(rel[0]) && !rel.includes('..'));
    const type = TYPES[path.extname(file)];
    if (!ok || !type) { res.writeHead(404); return res.end('404'); }
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-cache' });
    res.end(body);
  } catch {
    res.writeHead(404);
    res.end('404');
  }
});

const lobby = new Lobby();
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 4096 });
wss.on('connection', (ws) => lobby.connect(ws));

let last = performance.now();
const loop = setInterval(() => {
  const now = performance.now();
  lobby.update(Math.min(0.25, (now - last) / 1000));
  last = now;
}, 8);

server.on('error', (e) => {
  console.error(e.code === 'EADDRINUSE' ? `端口 ${PORT} 已经被占用，换一个试试：PORT=3001 npm start` : e.message);
  process.exit(1);
});
server.listen(PORT, () => {
  const lan = Object.values(networkInterfaces()).flat().filter((i) => i && i.family === 'IPv4' && !i.internal).map((i) => i.address);
  console.log(`\n  咻咻大作战 已启动\n\n  本机打开：   http://localhost:${PORT}`);
  for (const ip of lan) console.log(`  同一 WiFi： http://${ip}:${PORT}`);
  console.log('');
});
const stop = () => { clearInterval(loop); wss.close(); server.close(() => process.exit(0)); setTimeout(() => process.exit(0), 500).unref(); };
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
