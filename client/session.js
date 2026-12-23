import { Sim } from '../shared/sim.js';
import { DT, BOT_NAMES, CHARS, SWORD, BOW, MODES } from '../shared/constants.js';
import { stepMove, canAct, has } from '../shared/movement.js';
import { World } from '../shared/world.js';
import { packInput } from '../shared/net.js';

const lerp = (a, b, t) => a + (b - a) * t;
const lerpA = (a, b, t) => { let d = (b - a) % 6.28319; if (d > 3.14159) d -= 6.28319; if (d < -3.14159) d += 6.28319; return a + d * t; };

/** 两个快照之间插值。瞬移（换位、复活）不插值。 */
export function blend(A, B, k) {
  if (!A || A === B) return B;
  const pa = new Map(A.P.map((p) => [p.id, p]));
  const S = { ...B, t: lerp(A.t, B.t, k) };
  S.P = B.P.map((b) => {
    const a = pa.get(b.id);
    if (!a || a.hid || b.hid || !a.on || !b.on || Math.hypot(a.x - b.x, a.z - b.z) > 2.2) return { ...b };
    return { ...b, x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), z: lerp(a.z, b.z, k), a: lerpA(a.a, b.a, k) };
  });
  const mix = (l, m) => { const o = new Map(l.map((q) => [q.id, q])); return m.map((b) => { const a = o.get(b.id); return a ? { ...b, x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k), z: lerp(a.z, b.z, k) } : b; }); };
  S.J = mix(A.J, B.J);
  S.B = mix(A.B, B.B);
  return S;
}

const pick = (l, r = Math.random) => l[Math.floor(r() * l.length)];

/** 单机：在浏览器里直接跑整局模拟 */
export class LocalSession {
  constructor({ map, mode, teams = true, size = 2, diff = 'normal', me, watch = false, time, respawn }) {
    this.kind = 'local';
    this.sim = new Sim({ map, mode, teams, diff, seed: (Math.random() * 1e9) | 0, time, respawn });
    this.selfId = watch ? null : 'me';
    const names = [...BOT_NAMES].sort(() => Math.random() - 0.5), chars = CHARS.map((c) => c.id).filter((c) => c !== me?.char).sort(() => Math.random() - 0.5);
    if (mode === 'practice') {
      this.sim.addPlayer({ id: 'me', ...me, team: 0 });
      const put = (id, name, team, brain, x, z) => { const p = this.sim.addPlayer({ id, name, char: 'dog', team, bot: true, brain }); p.home = { x, z }; };
      put('d1', '稻草人', 1, 'dummy', 12.5, 9.2); put('d2', '稻草人', 1, 'dummy', 18.5, 12.6); put('d3', '射箭稻草人', 1, 'archer', 21.5, 9.5); put('m1', '受伤的队友', 0, 'mate', 3.7, 12.7);
    } else {
      const n = size * 2;
      for (let i = 0; i < n; i++) {
        if (i === 0 && !watch) this.sim.addPlayer({ id: 'me', ...me, team: 0 });
        else this.sim.addPlayer({ id: 'b' + i, name: names[i % names.length], char: chars[i % chars.length], team: i % 2, bot: true });
      }
    }
    this.sim.start();
    this.sim.step();
    this.events = this.sim.events; this.sim.events = [];
    this.cur = this.prev = this.sim.snapshot(this.selfId);
    this.acc = 0; this.scale = 1; this.freeze = 0;
    this.seq = 0;
  }
  get cfg() { return this.sim.cfg; }
  get tiles() { return []; }
  roster() { return this.sim.roster(); }
  get rosterVer() { return this.sim.rosterVer; }
  frame(dt, sample) {
    if (this.paused) return { S: this.cur, events: [], simDt: 0 };
    if (this.freeze > 0) { this.freeze -= dt; dt *= 0.06; } // 命中停顿
    const sdt = Math.min(dt, 0.1) * this.scale;
    this.acc += sdt;
    let out = this.events;
    this.events = [];
    while (this.acc >= DT) {
      this.acc -= DT;
      const me = this.selfId && this.sim.get(this.selfId);
      if (me) me.inp = { ...sample(), seq: ++this.seq };
      this.sim.step();
      if (this.sim.events.length) { out = out.concat(this.sim.events); this.sim.events = []; }
      this.prev = this.cur;
      this.cur = this.sim.snapshot(this.selfId);
    }
    return { S: blend(this.prev, this.cur, this.acc / DT), events: out, simDt: sdt };
  }
  hitstop(s) { this.freeze = Math.max(this.freeze, s); }
  result() { return this.sim.result(); }
  leave() {}
}

const DELAY = 0.1; // 其他玩家的插值延迟（秒）

/** 联网：服务器说了算；自己的移动先在本地预测，收到服务器状态后再校正 */
export class NetSession {
  constructor(net, begin) {
    this.kind = 'net';
    this.net = net;
    this.selfId = begin.you;
    this.cfg = begin.cfg;
    this._roster = begin.roster; this.rosterVer = 1;
    this.world = new World(begin.cfg.map, begin.cfg.mode);
    this.world.apply(begin.tiles);
    this.tiles = begin.tiles;
    this.buf = [begin.snap];
    this.picks = begin.snap.I || [];
    this.off = begin.snap.t - performance.now() / 1000;
    this.queue = []; this.now = []; this.pending = [];
    this.seq = 0; this.acc = 0;
    this.pred = null; this.ex = this.ey = this.ez = 0;
    this.lastInp = null; this.swingAt = -9; this.combo = 0;
    this.sync(begin.snap);
  }
  roster() { return this._roster; }
  onRoster(r) { this._roster = r; this.rosterVer++; }
  onSnap(s, ev) {
    if (s.I) this.picks = s.I; else s.I = this.picks;
    const o = s.t - performance.now() / 1000;
    this.off += (o - this.off) * (Math.abs(o - this.off) > 0.5 ? 1 : 0.08);
    this.buf.push(s);
    if (this.buf.length > 40) this.buf.shift();
    for (const e of ev) {
      if (e.e === 'tile') this.world.apply([e.c]);
      if (e.e === 'round') this.world.reset();
      // 和自己有关的立刻播放，其他人的跟着插值时间走
      const mine = e.p === this.selfId || e.v === this.selfId || e.by === this.selfId || e.a === this.selfId || e.b === this.selfId || e.k === this.selfId;
      if (e.e === 'swing' && e.p === this.selfId && performance.now() / 1000 - this.swingAt < 0.45) continue;
      if (mine || ['tile', 'round', 'go', 'roundEnd', 'over'].includes(e.e)) this.now.push(e); else this.queue.push([s.t, e]);
    }
    this.sync(s);
  }
  /** 用服务器状态重置预测，再把还没确认的输入重放一遍 */
  sync(s) {
    const m = s.me;
    if (!m) { this.pred = null; return; }
    const old = this.pred && this.pred.alive && m.alive ? { x: this.pred.x + this.ex, y: this.pred.y + this.ey, z: this.pred.z + this.ez } : null;
    const p = (this.pred = { ...m, fx: { ...m.fx } });
    this.pending = this.pending.filter((i) => i.seq > m.ack);
    let t = s.t;
    for (const i of this.pending) { t += DT; stepMove(p, i, DT, this.world, t); }
    this.predT = t;
    if (old) {
      this.ex = old.x - p.x; this.ey = old.y - p.y; this.ez = old.z - p.z;
      if (Math.hypot(this.ex, this.ey, this.ez) > 2.2) this.ex = this.ey = this.ez = 0;
    } else this.ex = this.ey = this.ez = 0;
  }
  frame(dt, sample) {
    this.acc = Math.min(this.acc + dt, 0.15);
    const out = this.now; this.now = [];
    const last = this.buf[this.buf.length - 1];
    while (this.acc >= DT) {
      this.acc -= DT;
      const i = { ...sample(), seq: ++this.seq };
      this.net.send({ t: 'i', q: packInput(i) });
      this.pending.push(i);
      if (this.pending.length > 90) this.pending.shift();
      const p = this.pred;
      if (p && p.alive) {
        this.predT += DT;
        stepMove(p, i, DT, this.world, this.predT, (e, q) => { if (e !== 'jump') return; out.push({ e, p: this.selfId, x: q.x, y: q.y, z: q.z, local: 1 }); });
        this.predictSwing(i, p, out);
      }
      this.lastInp = i;
    }
    const k = Math.exp(-dt * 14);
    this.ex *= k; this.ey *= k; this.ez *= k;

    const T = performance.now() / 1000 + this.off - DELAY;
    while (this.queue.length && this.queue[0][0] <= T + 0.02) out.push(this.queue.shift()[1]);
    let a = this.buf[0], b = this.buf[this.buf.length - 1];
    for (let n = this.buf.length - 1; n > 0; n--) if (this.buf[n - 1].t <= T) { a = this.buf[n - 1]; b = this.buf[n]; break; }
    const S = blend(a, b, Math.max(0, Math.min(1, (T - a.t) / (b.t - a.t || 1))));
    Object.assign(S, { me: last.me, ph: last.ph, end: last.end, sc: last.sc, I: last.I || this.picks, C: last.C, rd: last.rd, atk: last.atk });
    const mine = S.P.find((p) => p.id === this.selfId), fresh = last.P.find((p) => p.id === this.selfId), p = this.pred;
    if (mine && fresh && p) {
      Object.assign(mine, fresh);
      if (p.alive && fresh.on) {
        mine.x = p.x + this.ex; mine.y = Math.max(0, p.y + this.ey); mine.z = p.z + this.ez; mine.vx = p.vx; mine.vz = p.vz; mine.g = p.ground ? 1 : 0;
        if (this.lastInp && canAct(p, last.t)) mine.a = this.lastInp.yaw + (has(p, 'crown', last.t) ? Math.PI : 0);
        mine.ch = this.localCharge(S);
      }
    }
    return { S, events: out.filter((e) => !(e.e === 'jump' && e.p === this.selfId && !e.local)), simDt: dt };
  }
  localCharge(S) {
    const m = S.me, now = performance.now() / 1000;
    if (this.lastInp?.shoot && m.rng === 'bow' && !this.pred.down && S.ph === 'play' && now - this.swingAt > 0.3) { this.chT ??= now; return Math.min(1, Math.max(0.01, (now - this.chT) / BOW.chargeTime)); }
    this.chT = undefined;
    return 0;
  }
  /** 挥刀动画先放，不等服务器；伤害仍由服务器判定 */
  predictSwing(i, p, out) {
    const now = performance.now() / 1000, t = this.predT;
    if (!i.slash || p.down || !canAct(p, t) || has(p, 'chick', t) || p.busy || this.buf[this.buf.length - 1].ph !== 'play') return;
    const mal = has(p, 'mallet', t), cd = mal || this.combo === 2 ? 0.62 : SWORD.cooldown;
    if (now - this.swingAt < cd) return;
    this.combo = now - this.swingAt < SWORD.comboWindow ? (this.combo + 1) % 3 : 0;
    this.swingAt = now;
    const spin = this.combo === 2 && !mal, big = has(p, 'crown', t) ? 1.65 : has(p, 'lion', t) ? 1.6 : 1;
    out.push({ e: 'swing', p: this.selfId, c: spin ? 2 : this.combo % 2, r: SWORD.range * big * (mal ? 1.12 : 1), a: spin ? 6.28 : has(p, 'lion', t) ? 3.6 : SWORD.arc, m: mal ? 1 : 0, local: 1 });
  }
  hitstop() {}
  leave() { this.net.send({ t: 'leave' }); }
}

/** WebSocket 连接，负责收发和断线提示 */
export class Net {
  constructor(url, on) {
    this.on = on;
    this.ping = 0;
    const w = (this.ws = new WebSocket(url));
    w.onopen = () => { on('open'); this.timer = setInterval(() => this.send({ t: 'ping', c: Math.round(performance.now()) }), 2000); };
    w.onmessage = (m) => { let d; try { d = JSON.parse(m.data); } catch { return; } if (d.t === 'pong') this.ping = Math.round(performance.now() - d.c); else on(d.t, d); };
    w.onclose = () => { clearInterval(this.timer); on('close', { had: this.was }); };
    w.onerror = () => {};
  }
  send(o) { if (this.ws.readyState === 1) this.ws.send(JSON.stringify(o)); }
  close() { this.ws.onclose = null; clearInterval(this.timer); this.ws.close(); }
}
export { pick, MODES };
