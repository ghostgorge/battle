import { Sim } from '../shared/sim.js';
import { DT, MODES, DIFFS, CHARS, BOT_NAMES } from '../shared/constants.js';
import { MAP_IDS } from '../shared/maps.js';
import { unpackInput } from '../shared/net.js';

const ABC = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ'; // 去掉容易看错的 0/O/1/I
const MAX_ROOMS = 200, MAX_HUMANS = 8, SEND_EVERY = 2; // 60Hz 模拟，30Hz 发送
const pick = (l) => l[Math.floor(Math.random() * l.length)];
const cleanName = (s) => String(s ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 8) || '玩家';
const cleanChar = (c) => (CHARS.some((k) => k.id === c) ? c : 'fox');

class Client {
  constructor(ws, id) { this.ws = ws; this.id = id; this.name = '玩家'; this.char = 'fox'; this.side = 0; this.room = null; this.q = []; this.budget = 200; }
  send(o) { if (this.ws.readyState === 1 && this.ws.bufferedAmount < 1e6) this.ws.send(typeof o === 'string' ? o : JSON.stringify(o)); }
}

class Room {
  constructor(lobby, code, auto) {
    this.lobby = lobby; this.code = code; this.auto = auto; // auto = 快速匹配房，自动开局并循环
    this.clients = []; this.host = null; this.sim = null; this.acc = 0;
    this.cfg = { map: 'meadow', mode: 'dojo', teams: true, size: 2, diff: 'normal', fill: true };
    this.startIn = auto ? 8 : 0;
    this.pickVer = new Map();
  }
  add(c) {
    c.room = this; c.q = [];
    this.clients.push(c);
    this.host ??= c;
    const n = [0, 1].map((s) => this.clients.filter((k) => k !== c && k.side === s).length);
    c.side = n[0] <= n[1] ? 0 : 1;
    if (this.sim && this.sim.phase !== 'over') {
      // 中途加入：接手一个电脑
      const bots = this.sim.players.filter((p) => p.bot);
      const b = bots.find((p) => p.side === c.side) || bots[0];
      if (b) { this.sim.takeOver(b, c); c.side = b.side; this.begin(c); this.sendRoster(); }
    }
    this.sync();
  }
  remove(c) {
    this.clients = this.clients.filter((k) => k !== c);
    c.room = null;
    if (this.host === c) this.host = this.clients[0] || null;
    if (this.sim) { this.sim.toBot(c.id); this.sendRoster(); }
    if (!this.clients.length) this.lobby.rooms.delete(this.code);
    else this.sync();
  }
  sync() {
    const players = this.clients.map((k) => ({ id: k.id, name: k.name, char: k.char, side: k.side }));
    for (const c of this.clients) c.send({ t: 'room', code: this.code, auto: this.auto, host: this.host?.id, you: c.id, players, cfg: this.cfg, playing: !!this.sim, startIn: Math.ceil(this.startIn) });
  }
  setCfg(q) {
    const c = this.cfg;
    if (MAP_IDS.includes(q.map)) c.map = q.map;
    if (MODES[q.mode] && q.mode !== 'practice') c.mode = q.mode;
    if (typeof q.teams === 'boolean') c.teams = q.teams;
    if (Number.isInteger(q.size)) c.size = Math.max(1, Math.min(4, q.size));
    if (DIFFS[q.diff]) c.diff = q.diff;
    if (typeof q.fill === 'boolean') c.fill = q.fill;
    if (c.mode === 'bomb') c.teams = true;
    this.sync();
  }
  start() {
    if (this.sim) return;
    const c = this.cfg, hs = this.clients;
    let size = Math.max(c.size, Math.ceil(hs.length / 2));
    const cnt = [0, 1].map((s) => hs.filter((k) => k.side === s).length);
    if (c.teams) size = Math.max(size, ...cnt);
    size = Math.min(4, size);
    const sim = (this.sim = new Sim({ map: c.map, mode: c.mode, teams: c.teams, diff: c.diff, seed: (Math.random() * 1e9) | 0 }));
    const n = [0, 0];
    for (const h of hs) { if (n[h.side] >= size) h.side = 1 - h.side; n[h.side]++; h.q = []; sim.addPlayer({ id: h.id, name: h.name, char: h.char, team: h.side }); }
    const names = [...BOT_NAMES].sort(() => Math.random() - 0.5);
    // 不补电脑时，也至少保证对面有一个人
    const need = [0, 1].map((s) => (c.fill ? size - n[s] : n[s] ? 0 : 1));
    let k = 0;
    for (const s of [0, 1]) for (let i = 0; i < need[s]; i++) sim.addPlayer({ id: `bot${++k}`, name: names[k % names.length], char: pick(CHARS).id, team: s, bot: true });
    sim.start();
    sim.step();
    sim.events = [];
    this.acc = 0; this.overAt = 0;
    for (const h of hs) this.begin(h);
    this.sync();
  }
  begin(c) {
    c.q = [];
    this.pickVer.delete(c.id);
    c.send({ t: 'begin', you: c.id, ...this.sim.full(c.id) });
  }
  sendRoster() { const roster = this.sim.roster(); for (const c of this.clients) c.send({ t: 'roster', roster }); }

  update(dt) {
    const sim = this.sim;
    if (!sim) {
      if (this.auto && this.clients.length) {
        const b = Math.ceil(this.startIn);
        this.startIn -= dt;
        if (this.startIn <= 0) { this.start(); return; }
        if (Math.ceil(this.startIn) !== b) this.sync();
      }
      return;
    }
    this.acc += dt;
    while (this.acc >= DT) {
      this.acc -= DT;
      for (const c of this.clients) {
        const p = sim.get(c.id);
        if (!p) continue;
        // 网络抖动时积压的输入慢慢消化，积压太多就丢掉旧的
        while (c.q.length > 8) c.q.shift();
        if (c.q.length) p.inp = c.q.shift();
      }
      sim.step();
      if (sim.tick % SEND_EVERY === 0) this.broadcast();
      if (sim.phase === 'over' && sim.t >= sim.phaseEnd) { this.finish(); return; }
    }
  }
  broadcast() {
    const sim = this.sim, ev = sim.events;
    sim.events = [];
    for (const c of this.clients) {
      const me = sim.get(c.id), v = sim.pickVer, fresh = this.pickVer.get(c.id) !== v;
      this.pickVer.set(c.id, v);
      // 藏在草里的敌人，连脚步事件也不发，防止被看穿位置
      const seen = ev.filter((e) => !((e.e === 'jump' || e.e === 'land' || e.e === 'bounce') && me && e.p !== c.id && sim.get(e.p) && !sim.canSee(me, sim.get(e.p)))).map((e) => (e.e === 'rustle' && e.p !== c.id ? { e: 'rustle', x: e.x, z: e.z } : e));
      c.send({ t: 's', s: sim.snapshot(c.id, { picks: fresh }), ev: seen });
    }
  }
  finish() {
    this.sim = null;
    if (this.auto) {
      this.startIn = 6;
      this.cfg.map = pick(MAP_IDS.filter((m) => m !== this.cfg.map));
      this.cfg.mode = pick(['dojo', 'battle', 'bomb']);
      this.cfg.teams = true;
    }
    for (const c of this.clients) c.send({ t: 'end' });
    this.sync();
  }
}

export class Lobby {
  constructor() { this.rooms = new Map(); this.n = 0; }
  update(dt) { for (const r of this.rooms.values()) r.update(dt); }
  make(auto) {
    if (this.rooms.size >= MAX_ROOMS) return null;
    let code;
    do code = Array.from({ length: 4 }, () => pick(ABC)).join(''); while (this.rooms.has(code));
    const r = new Room(this, code, auto);
    this.rooms.set(code, r);
    return r;
  }
  connect(ws) {
    const c = new Client(ws, 'p' + ++this.n);
    const refill = setInterval(() => { c.budget = 200; }, 1000);
    ws.on('message', (raw) => {
      if (--c.budget < 0) return; // 每秒最多 200 条
      let m;
      try { m = JSON.parse(raw); } catch { return; }
      if (m && typeof m === 'object') this.on(c, m);
    });
    ws.on('close', () => { clearInterval(refill); c.room?.remove(c); });
    ws.on('error', () => {});
  }
  on(c, m) {
    const r = c.room;
    switch (m.t) {
      case 'i': { const i = unpackInput(m.q); if (i && r?.sim) c.q.push(i); break; }
      case 'ping': c.send({ t: 'pong', c: Number(m.c) || 0 }); break;
      case 'look': c.name = cleanName(m.name); c.char = cleanChar(m.char); r?.sync(); break;
      case 'create': { r?.remove(c); const n = this.make(false); if (!n) return c.send({ t: 'err', m: '房间太多了，等一会儿再试' }); if (m.cfg && typeof m.cfg === 'object') n.setCfg(m.cfg); n.add(c); break; }
      case 'join': {
        const n = this.rooms.get(String(m.code || '').toUpperCase().trim());
        if (!n) return c.send({ t: 'err', m: '没找到这个房间，检查一下房间号' });
        if (n === r) return;
        if (n.clients.length >= MAX_HUMANS) return c.send({ t: 'err', m: '这个房间满了' });
        r?.remove(c); n.add(c);
        break;
      }
      case 'quick': {
        r?.remove(c);
        const n = [...this.rooms.values()].find((q) => q.auto && q.clients.length < MAX_HUMANS && (!q.sim || q.sim.players.some((p) => p.bot))) || this.make(true);
        if (!n) return c.send({ t: 'err', m: '服务器满了，等一会儿再试' });
        n.add(c);
        break;
      }
      case 'cfg': if (r && r.host === c && !r.sim && !r.auto && m.cfg && typeof m.cfg === 'object') r.setCfg(m.cfg); break;
      case 'side': if (r && !r.sim) { c.side = m.side ? 1 : 0; r.sync(); } break;
      case 'start': if (r && r.host === c && !r.auto) r.start(); break;
      case 'leave': r?.remove(c); break;
    }
  }
}
