import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { WebSocket } from 'ws';
import { packInput, unpackInput } from '../shared/net.js';

const PORT = 20000 + (process.pid % 20000);
let srv;
test.before(async () => {
  srv = spawn(process.execPath, ['server/index.js'], { env: { ...process.env, PORT }, cwd: new URL('..', import.meta.url) });
  await new Promise((ok, no) => { srv.stdout.once('data', ok); srv.once('exit', no); });
});
test.after(() => srv.kill());

/** 一个最小的联网客户端 */
async function join() {
  const ws = new WebSocket(`ws://localhost:${PORT}/ws`), msgs = [];
  const waits = [];
  ws.on('message', (d) => { const m = JSON.parse(d); msgs.push(m); for (const w of [...waits]) if (w.f(m)) { waits.splice(waits.indexOf(w), 1); w.ok(m); } });
  await new Promise((ok) => ws.once('open', ok));
  return {
    ws, msgs, send: (o) => ws.send(typeof o === 'string' ? o : JSON.stringify(o)),
    until: (f, ms = 8000) => new Promise((ok, no) => { const w = { f, ok }; waits.push(w); setTimeout(() => no(new Error('等不到消息')), ms).unref(); }),
  };
}

test('只提供网页文件，服务器代码读不到', async () => {
  const get = async (p) => (await fetch(`http://localhost:${PORT}${p}`)).status;
  assert.equal(await get('/'), 200); assert.equal(await get('/shared/sim.js'), 200);
  for (const p of ['/server/index.js', '/package.json', '/.git/config', '/shared/%2e%2e/package.json', '/node_modules/ws/index.js']) assert.equal(await get(p), 404, p);
});

test('开房、加入、开打、移动、掉线后电脑接手', async () => {
  const a = await join(), b = await join();
  a.send({ t: 'look', name: '<b>小明</b>', char: 'cat' });
  let w = a.until((m) => m.t === 'room'); a.send({ t: 'create', cfg: { size: 2 } });
  const room = await w;
  assert.match(room.code, /^[0-9A-Z]{4}$/); assert.ok(!room.players[0].name.includes('<'));
  w = b.until((m) => m.t === 'err'); b.send({ t: 'join', code: '0000' }); await w;
  w = b.until((m) => m.t === 'room'); b.send({ t: 'join', code: room.code.toLowerCase() }); const r2 = await w;
  assert.equal(r2.players.length, 2); assert.notEqual(r2.players[0].side, r2.players[1].side);
  b.send({ t: 'start' }); // 不是房主，没用
  const [ba, bb] = [a.until((m) => m.t === 'begin'), b.until((m) => m.t === 'begin')]; a.send({ t: 'start' });
  const begin = await ba; await bb;
  assert.equal(begin.roster.length, 4); assert.equal(begin.roster.filter((p) => p.bot).length, 2);
  a.send('不是 JSON'); a.send({ t: 'i', q: [1, 'x', null, {}, 1, 2, 3] }); a.send({ t: 'i', q: 'bad' }); a.send('null');
  const first = (await a.until((m) => m.t === 's' && m.s.ph === 'play')).s;
  let seq = 10;
  const tick = setInterval(() => a.send({ t: 'i', q: packInput({ seq: seq++, mx: 0.7, mz: 0.3, yaw: 0, dist: 5, wep: 0 }) }), 16);
  const later = (await a.until((m) => m.t === 's' && m.s.t > first.t + 0.8)).s; clearInterval(tick);
  assert.ok(Math.hypot(later.me.x - first.me.x, later.me.z - first.me.z) > 0.8, '发了移动输入就应该动');
  assert.ok(later.me.ack > 10);
  w = a.until((m) => m.t === 'roster'); b.ws.close(); const ro = await w;
  assert.equal(ro.roster.length, 4); assert.equal(ro.roster.filter((p) => p.bot).length, 3);
  a.ws.close();
});

test('快速匹配会进同一个房间；开打后加入的人接手电脑', async () => {
  const a = await join(), b = await join();
  let w = a.until((m) => m.t === 'room'); a.send({ t: 'quick' }); const ra = await w;
  assert.ok(ra.auto);
  await a.until((m) => m.t === 'begin', 12000);
  w = b.until((m) => m.t === 'begin'); b.send({ t: 'quick' }); const late = await w;
  assert.equal(late.roster.length, 4); assert.equal(late.roster.filter((p) => !p.bot).length, 2);
  assert.ok(late.snap.P.length === 4 && late.snap.me);
  a.ws.close(); b.ws.close();
});

test('联网输入会检查和限幅', () => {
  assert.equal(unpackInput([1, 2, 3]), null); assert.equal(unpackInput([-1, 0, 0, 0, 0, 0, 0]), null);
  const i = unpackInput([5, 99, NaN, 1e9, -4, 31, 1]);
  assert.deepEqual([i.mx, i.mz, i.yaw, i.dist, i.jump, i.use2, i.wep], [1, 0, 20, 0, true, true, 1]);
});
