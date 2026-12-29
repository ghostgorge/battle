import { Sim } from '../shared/sim.js';
import { DT, BOT_NAMES, CHARS } from '../shared/constants.js';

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

export { pick };
