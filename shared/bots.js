import { DIFFS, SWORD, BOW, MAX_HP, STEALTH, clamp, angDiff } from './constants.js';
import { has, canAct } from './movement.js';
import { findPath, walkLine } from './nav.js';

const blank = () => ({ seq: 0, mx: 0, mz: 0, yaw: 0, dist: 6, jump: false, slash: false, shoot: false, use: false, use2: false, wep: 0 });
const HP_LOW = 2;

/** 电脑玩家。只通过“输入”影响游戏，和真人用的是同一套按键，不作弊。 */
export class BotBrain {
  constructor(sim, p) {
    this.sim = sim; this.p = p;
    this.D = DIFFS[sim.cfg.diff] || DIFFS.normal;
    this.style = sim.rng(); // 0 爱射箭，1 爱贴身
    this.idx = sim.players.indexOf(p);
    this.yaw = 0;
    this.reset();
  }
  reset() {
    Object.assign(this, {
      nextThink: 0, goal: null, target: null, seen: new Map(), path: null, pathAt: 0, pathKey: '', shootEnd: 0, nextShot: 0,
      nextItem: 0, nextSlash: 0, strafe: 1, strafeAt: 0, judged: new Set(), parry: 0, jumpUntil: 0, stuckAt: 0, lastX: 0, lastZ: 0, skip: new Map(), side: 0, sideUntil: 0, seenAt: 0, confused: 0,
    });
    this.p.slow = 1;
  }
  think() {
    const s = this.sim, p = this.p, t = s.t, i = blank();
    i.yaw = this.yaw;
    if (!p.alive || s.phase === 'over' || s.phase === 'wait') return i;
    if (s.phase === 'count') { i.yaw = p.yaw; this.yaw = p.yaw; return i; }
    if (t >= this.nextThink) { this.nextThink = t + this.D.think * (0.8 + s.rng() * 0.4); this.decide(); }
    if (p.down) { this.crawl(i); return this.finish(i); }
    if (!canAct(p, t)) { this.shootEnd = 0; return this.finish(i); }
    this.act(i);
    if (!this.holding) this.defend(i);
    return this.finish(i);
  }
  finish(i) {
    const { p, D } = this, t = this.sim.t;
    this.yaw = i.yaw;
    if (p.ground && !i.jump) this.shyFence(i);
    // 简单/普通电脑跑得稍慢，给小朋友留点余地
    i.mx *= D.speed; i.mz *= D.speed;
    if (has(p, 'crown', t)) {
      // 电脑也要面对“颠倒”：熟练的会自己反过来按，手笨的经常按错
      if (t > this.confused + 0.6) { this.confused = t; this.muddle = this.sim.rng() < D.clumsy; }
      if (!this.muddle) { i.mx = -i.mx; i.mz = -i.mz; i.yaw += Math.PI; }
    }
    return i;
  }
  foes() { return this.sim.players.filter((q) => q.team !== this.p.team && q.alive); }
  mates() { return this.sim.players.filter((q) => q.team === this.p.team && q !== this.p && q.alive); }
  dist(o) { return Math.hypot(o.x - this.p.x, o.z - this.p.z); }

  // ───────────── 决策 ─────────────
  decide() {
    const s = this.sim, p = this.p, t = s.t, rng = s.rng;
    const foes = this.foes().filter((q) => s.canSee(p, q) && this.dist(q) < 15);
    for (const q of foes) this.seen.set(q.id, { x: q.x, z: q.z, t });
    // 选目标：近的、残血的优先；已经被别人盯上的往后排，避免围殴同一个人
    let best = null, bs = 1e9;
    for (const q of foes) {
      let c = this.dist(q) + q.hp * 0.4;
      if (q.down) c += 9;
      if (q.c4) c -= 6;
      if (has(q, 'freeze', t) || has(q, 'chick', t)) c -= 3;
      for (const m of s.players) if (m !== p && m.brain?.target === q) c += q.bot ? 1.2 : 3;
      if (q === this.target) c -= 1.5;
      if (c < bs) { bs = c; best = q; }
    }
    if (best !== this.target) this.seenAt = t;
    this.target = best;

    const goals = [];
    const add = (score, g) => goals.push({ score, ...g });
    const obj = s.cfg.mode === 'bomb' ? this.objective() : null;
    if (obj) add(obj.score, obj);

    for (const m of this.mates()) {
      const d = this.dist(m);
      if (m.down) add(10 - d * 0.4, { type: 'touch', id: m.id });
      else if (has(m, 'freeze', t) && d < 6) add(8 - d * 0.6, { type: 'touch', id: m.id });
      else if (p.hp <= HP_LOW && t > p.healNext && d < 11 && !best) add(6 - d * 0.3, { type: 'touch', id: m.id });
      else if (m.hp <= HP_LOW && t > m.healNext && d < 9 && !best) add(5.2 - d * 0.35, { type: 'touch', id: m.id });
    }
    for (const o of s.picks) {
      if (this.skip.get(o.id) > t) continue;
      const v = this.worth(o);
      if (v <= 0) continue;
      const d = this.dist(o);
      if (d < 14) add(v - d * 0.45, { type: 'pick', id: o.id, x: o.x, z: o.z });
    }
    if (best) add(5 + (p.hp > HP_LOW ? 1 : -1.6) - this.dist(best) * 0.12, { type: 'fight' });
    if (p.hp <= HP_LOW && !p.armor) {
      const g = this.nearGrass();
      if (g) add(4.6 - this.dist(g) * 0.25, { type: 'hide', x: g.x, z: g.z });
    }
    // 没看见人：去最后见到的位置搜，或者随便走走
    let mem = null;
    for (const [id, m] of this.seen) {
      const q = s.get(id);
      if (!q?.alive || t - m.t > 7) { this.seen.delete(id); continue; }
      if (!mem || m.t > mem.t) mem = m;
    }
    if (mem && !best) add(2.6 - this.dist(mem) * 0.05, { type: 'go', x: mem.x, z: mem.z });
    const keep = this.goal?.type === 'roam' && Math.hypot(this.goal.x - p.x, this.goal.z - p.z) > 1.5 && t < this.goal.until;
    add(1, keep ? this.goal : { type: 'roam', ...this.roamPoint(), until: t + 7 });
    goals.sort((a, b) => b.score - a.score);
    const g = goals[0];
    if (this.goal?.type === g.type && this.goal.id === g.id) g.since = this.goal.since;
    g.since ??= t;
    // 同一件东西追太久说明够不着，先放弃
    if (g.type === 'pick' && t - g.since > 6) { this.skip.set(g.id, t + 10); }
    this.goal = g;
    this.planItem(rng);
  }
  roamPoint() {
    const W = this.sim.world, R = this.sim.ring();
    for (let k = 0; k < 12; k++) {
      let x = 1 + this.sim.rng() * (W.w - 2), z = 1 + this.sim.rng() * (W.h - 2);
      if (this.sim.rng() < 0.4) { x = W.w / 2 + (x - W.w / 2) * 0.4; z = W.h / 2 + (z - W.h / 2) * 0.4; }
      if (R && Math.hypot(x - W.w / 2, z - W.h / 2) > R - 1.5) continue;
      const i = W.idx(x, z);
      if (i >= 0 && !W.treeAt[i] && W.height[i] === 0) return { x, z };
    }
    return { x: W.w / 2, z: W.h / 2 };
  }
  worth(o) {
    const p = this.p, t = this.sim.t, R = this.sim.ring();
    if (R && Math.hypot(o.x - this.sim.world.w / 2, o.z - this.sim.world.h / 2) > R) return 0;
    switch (o.k) {
      case 'arrow': return p.arrows >= BOW.max ? 0 : p.arrows <= 1 ? 6.5 : p.arrows < 4 ? 4 : 2;
      case 'broken': return p.arrows < 3 ? 3.4 : 0;
      case 'heart': return p.hp >= MAX_HP ? 0 : 5 + (MAX_HP - p.hp);
      case 'arrows': return p.arrows >= BOW.max ? 0 : 5 + (p.arrows < 2 ? 2 : 0);
      case 'armor': return p.armor ? 0 : 7;
      case 'crown': return 7.5;
      case 'mallet': return this.D.clumsy > 0.3 ? 4 : 2;
      case 'speed': case 'wings': case 'cloak': return 5;
      case 'lion': case 'eagle': case 'dragon': return has(p, 'crown', t) ? 0 : 6.5;
      default: return p.slots.length < 2 ? 5.4 : 0;
    }
  }
  nearGrass() {
    const W = this.sim.world, p = this.p;
    let best = null, bd = 9;
    for (let j = Math.max(0, Math.floor(p.z) - 7); j < Math.min(W.h, p.z + 7); j++)
      for (let i = Math.max(0, Math.floor(p.x) - 7); i < Math.min(W.w, p.x + 7); i++)
        if (W.grass[j * W.w + i] === 1) {
          const d = Math.hypot(i + 0.5 - p.x, j + 0.5 - p.z);
          if (d < bd) { bd = d; best = { x: i + 0.5, z: j + 0.5 }; }
        }
    return best;
  }
  objective() {
    const s = this.sim, p = this.p, c = s.c4, sites = s.world.sites;
    if (!c) return null;
    const around = (o, r) => { const a = this.idx * 2.4 + s.round; return { x: clamp(o.x + Math.cos(a) * r, 0.6, s.world.w - 0.6), z: clamp(o.z + Math.sin(a) * r, 0.6, s.world.h - 0.6) }; };
    if (p.side === s.atk) {
      if (p.c4) return { type: 'plant', score: 8.5, ...sites[s.botSite] };
      if (c.state === 'dropped') {
        const me = this.dist(c), near = !this.mates().some((m) => !m.down && m.bot && Math.hypot(m.x - c.x, m.z - c.z) < me);
        return { type: 'go', score: near ? 9 : 3.5, x: c.x, z: c.z };
      }
      if (c.state === 'planted') return { type: 'guard', score: 4.8, ...around(c, 2.8) };
      const q = s.get(c.by);
      return { type: 'go', score: 4.2, ...(q && !q.bot ? around(q, 2.2) : around(sites[s.botSite], 2.5)) };
    }
    if (c.state === 'planted') {
      const me = this.dist(c), near = !this.mates().some((m) => !m.down && Math.hypot(m.x - c.x, m.z - c.z) < me - 0.3);
      return near ? { type: 'defuse', score: 9.2, x: c.x, z: c.z } : { type: 'guard', score: 5.6, ...around(c, 2.4) };
    }
    const site = sites[(this.idx + s.round) % 2];
    return { type: 'guard', score: this.dist(site) > 7 ? 6.6 : 4.4, ...around(site, 2.6) };
  }

  // ───────────── 行动 ─────────────
  act(i) {
    const s = this.sim, p = this.p, t = s.t, g = this.goal, q = this.target;
    this.holding = false;
    if (!g) return;
    const see = q && q.alive && s.canSee(p, q);
    const near = see && this.dist(q) < 3.2;

    if (g.type === 'plant' || g.type === 'defuse') {
      const ready = g.type === 'plant' ? s.siteAt(p) >= 0 && this.dist(g) < 1.2 : this.dist(s.c4) < 1.15;
      const late = s.phaseEnd - t < 7;
      if (ready && (!near || late || p.act > 0.55)) { i.use = true; this.holding = true; return; }
      if (!near || g.type === 'defuse') { this.go(i, g.x, g.z); if (see) this.combat(i, q, true); return; }
    }
    if (g.type === 'touch') {
      const m = s.get(g.id);
      if (m?.alive) {
        if (this.dist(m) > 0.95) this.go(i, m.x, m.z);
        if (see) this.combat(i, q, true);
        return;
      }
    }
    if (g.type === 'pick') { this.go(i, g.x, g.z); if (see) this.combat(i, q, true); return; }
    if (g.type === 'hide') {
      if (this.dist(g) > 0.4) this.go(i, g.x, g.z);
      if (near) this.combat(i, q, false);
      return;
    }
    if (see && (g.type === 'fight' || this.dist(q) < 8)) { this.combat(i, q, false); return; }
    if (g.type === 'guard' && this.dist(g) < 0.8) { i.yaw = this.yaw + Math.sin(t * 0.9 + this.idx) * 0.02; return; }
    if (g.x !== undefined) this.go(i, g.x, g.z);
    if (see) this.combat(i, q, true);
  }

  combat(i, q, busy) {
    const s = this.sim, p = this.p, t = s.t, W = s.world, D = this.D;
    const dx = q.x - p.x, dz = q.z - p.z, d = Math.hypot(dx, dz) || 0.01, ang = Math.atan2(dz, dx);
    const los = W.clear(p.x, p.y + 0.72, p.z, q.x, q.y + 0.6, q.z);
    const reach = SWORD.range * (has(p, 'lion', t) ? 1.55 : has(p, 'crown', t) ? 1.6 : 1);
    const chick = has(p, 'chick', t);
    i.wep = p.arrows > 0 ? 0 : 1;
    if (t > this.strafeAt) { this.strafeAt = t + 0.6 + s.rng() * 1.2; this.strafe = s.rng() < 0.5 ? -1 : 1; }

    if (!busy) {
      const armed = p.arrows > 0 || has(p, 'dragon', t);
      let want = armed ? 6.5 - this.style * 4.8 : 1.2;
      if (has(p, 'mallet', t) || has(p, 'lion', t) || q.fx.freeze > t || q.fx.stun > t) want = 1.2;
      if (has(p, 'eagle', t)) want = 7.5;
      if (p.hp <= HP_LOW && armed) want += 2;
      if (chick) want = 9;
      const canWalk = walkLine(W, p.x, p.z, q.x, q.z, p.y);
      if (los && (canWalk || d < want)) {
        const r = d > want + 0.6 ? 1 : d < want - 0.8 ? -0.9 : 0, st = d < 2.2 && want < 2 ? 0.25 : 0.65;
        let mx = Math.cos(ang) * r - Math.sin(ang) * this.strafe * st, mz = Math.sin(ang) * r + Math.cos(ang) * this.strafe * st;
        // 往后退撞墙就换方向
        if (!walkLine(W, p.x, p.z, p.x + mx * 0.9, p.z + mz * 0.9, p.y)) { this.strafe *= -1; mx = Math.cos(ang) * Math.max(0, r); mz = Math.sin(ang) * Math.max(0, r); }
        i.mx = mx; i.mz = mz;
      } else this.go(i, q.x, q.z);
    }
    if (chick) return;
    if (t - this.seenAt < D.react) { i.yaw = this.turn(ang); return; }

    // 贴身就砍
    if (d < reach + 0.15 && Math.abs(q.y - p.y) < 0.9 && !(q.inv > t && !q.down)) {
      i.yaw = ang;
      if (t > this.nextSlash) { i.slash = true; this.nextSlash = t + 0.05 + D.swing * (0.4 + s.rng()); this.shootEnd = 0; }
      return;
    }
    // 射箭 / 弹弓
    const sling = p.arrows <= 0;
    const range = sling ? (has(p, 'dragon', t) ? 9 : 5.5) : 11.5;
    if (this.shootEnd) {
      const sp = sling ? 13.5 : BOW.minSpeed + (BOW.maxSpeed - BOW.minSpeed) * clamp((this.shootEnd - this.shootStart) / BOW.chargeTime, 0, 1);
      const lead = (d / sp) * (1 - D.aim * 3 < 0 ? 0 : 1 - D.aim * 2.5);
      i.yaw = Math.atan2(q.z + q.vz * lead - p.z, q.x + q.vx * lead - p.x) + this.err;
      i.shoot = t < this.shootEnd;
      if (!i.shoot) { this.shootEnd = 0; if (!los) i.shoot = true; }
      return;
    }
    i.yaw = this.turn(ang);
    if (los && d < range && t > this.nextShot && Math.abs(q.y - p.y) < 1.6) {
      this.shootStart = t;
      this.shootEnd = t + (sling ? 0.1 : clamp(d / 16, 0.15, 0.62) + s.rng() * 0.1);
      this.err = (s.rng() - 0.5) * 2 * D.aim;
      this.nextShot = t + D.shot * (0.7 + s.rng() * 0.7) * (sling ? 0.7 : 1);
      i.shoot = true;
    }
  }
  /** 不打算跳过去时，别往通电的电网上蹭 */
  shyFence(i) {
    const p = this.p, s = this.sim, t = s.t;
    for (const f of [...s.world.fences, ...s.nets]) {
      if (f.team === p.team || s.world.fenceState(f, t + 0.25) !== 2) continue;
      const vx = f.x2 - f.x1, vz = f.z2 - f.z1, u = clamp(((p.x - f.x1) * vx + (p.z - f.z1) * vz) / (vx * vx + vz * vz), 0, 1);
      const ox = f.x1 + vx * u - p.x, oz = f.z1 + vz * u - p.z, d = Math.hypot(ox, oz) || 0.01;
      if (d > 1) continue;
      const into = (i.mx * ox + i.mz * oz) / d;
      if (into > 0) { i.mx -= (ox / d) * into; i.mz -= (oz / d) * into; }
      if (d < 0.65) { i.mx -= ox / d; i.mz -= oz / d; }
    }
  }
  turn(a) { return this.yaw + clamp(angDiff(a, this.yaw), -0.22, 0.22); }

  /** 沿路径走，遇到台阶和通电的电网就跳 */
  go(i, x, z) {
    const s = this.sim, p = this.p, t = s.t, W = s.world;
    const key = `${Math.floor(x)},${Math.floor(z)}`;
    if (!this.path || t > this.pathAt || (key !== this.pathKey && t > this.pathAt - 0.45)) {
      this.path = findPath(W, p.x, p.z, x, z, { climb: has(p, 'wings', t) ? 2.1 : 1.05, ring: s.ring() });
      this.pathKey = key;
      this.pathAt = t + 0.8 + s.rng() * 0.3;
      if (!this.path) {
        if (this.goal?.type === 'pick') this.skip.set(this.goal.id, t + 10);
        this.path = [{ x, z }];
      }
    }
    const P = this.path;
    while (P.length > 1 && Math.hypot(P[0].x - p.x, P[0].z - p.z) < 0.42) P.shift();
    let k = 0;
    for (let n = Math.min(P.length - 1, 5); n > 0; n--) if (walkLine(W, p.x, p.z, P[n].x, P[n].z, p.y)) { k = n; break; }
    if (k) P.splice(0, k);
    const n = P[0];
    if (!n) return;
    const dx = n.x - p.x, dz = n.z - p.z, d = Math.hypot(dx, dz);
    if (d < 0.12) return;
    let mx = dx / d, mz = dz / d;
    if (W.H(n.x, n.z) > p.y + 0.2 && d < 1.35) this.jumpUntil = t + 0.3;
    for (const f of [...W.fences, ...s.nets]) {
      if (f.team === p.team || W.fenceState(f, t + 0.15) !== 2) continue;
      const vx = f.x2 - f.x1, vz = f.z2 - f.z1, u = clamp(((p.x - f.x1) * vx + (p.z - f.z1) * vz) / (vx * vx + vz * vz), 0, 1);
      const ox = f.x1 + vx * u - p.x, oz = f.z1 + vz * u - p.z, od = Math.hypot(ox, oz);
      if (od < 1.35 && ox * mx + oz * mz > 0.35 * od && p.ground) this.jumpUntil = t + 0.3;
    }
    // 卡住了：侧移 + 跳
    if (t > this.stuckAt) {
      if (Math.hypot(p.x - this.lastX, p.z - this.lastZ) < 0.3) { this.jumpUntil = t + 0.3; this.sideUntil = t + 0.45; this.side = s.rng() < 0.5 ? 1 : -1; this.path = null; }
      this.lastX = p.x; this.lastZ = p.z; this.stuckAt = t + 0.75;
    }
    if (t < this.sideUntil) { const a = mx; mx = mx * 0.3 - mz * this.side; mz = mz * 0.3 + a * this.side; }
    i.mx = mx; i.mz = mz;
    if (t < this.jumpUntil) i.jump = true;
    if (!this.target) i.yaw = this.turn(Math.atan2(mz, mx));
    // 打碎挡路的箱子
    const bi = W.idx(p.x + mx * 1.1, p.z + mz * 1.1);
    if (bi >= 0 && W.block[bi] === 3 && s.rng() < 0.04) { i.yaw = Math.atan2(mz, mx); i.slash = true; }
  }

  // ───────────── 防守：斩箭、跳箭、躲炸弹 ─────────────
  defend(i) {
    const s = this.sim, p = this.p, t = s.t, D = this.D;
    for (const a of s.proj) {
      if (a.team === p.team || a.dead) continue;
      const rx = p.x - a.x, rz = p.z - a.z, sp = Math.hypot(a.vx, a.vz) || 1;
      const tt = (rx * a.vx + rz * a.vz) / (sp * sp);
      if (tt < 0 || tt > 0.42) continue;
      const miss = Math.hypot(rx - a.vx * tt, rz - a.vz * tt);
      if (miss > 0.75) continue;
      if (!this.judged.has(a.id)) {
        this.judged.add(a.id);
        const r = s.rng();
        // 出刀早晚不一：早一点是普通斩箭，掐准了才是完美弹反
        if (r < D.parry && !has(p, 'chick', t)) { this.parry = a.id; this.parryDist = s.rng() < D.parry * 0.5 ? 2.3 : 4.5; }
        else if (r < D.parry + D.hop) this.jumpUntil = t + 0.32;
      }
      if (this.parry === a.id && Math.hypot(rx, rz) < this.parryDist) { i.yaw = Math.atan2(-rz, -rx); i.slash = true; i.shoot = false; this.shootEnd = 0; }
    }
    if (this.judged.size > 200) this.judged.clear();
    for (const b of s.bombs) {
      const d = Math.hypot(b.x - p.x, b.z - p.z);
      if (d > 3.3 || (b.owner === p.id && b.fuse > 1)) continue;
      if (D.parry > 0.5 && d < 1.7 && b.team !== p.team) { i.yaw = Math.atan2(p.z - b.z, p.x - b.x) + Math.PI; i.slash = true; continue; }
      if (s.rng() < D.clumsy * 0.3) continue;
      i.mx = (p.x - b.x) / (d || 1); i.mz = (p.z - b.z) / (d || 1);
    }
    const R = s.ring();
    if (R) {
      const cx = s.world.w / 2, cz = s.world.h / 2, d = Math.hypot(p.x - cx, p.z - cz);
      if (d > R - 0.8) this.go(i, cx + (p.x - cx) * 0.3, cz + (p.z - cz) * 0.3);
    }
    if (t < this.jumpUntil) i.jump = true;
    if (has(p, 'wings', t) && !p.ground) i.jump = true;
    if (this.itemPlan && this.itemPlan.until > t) this.runItem(i); else this.itemPlan = null;
  }

  // ───────────── 用道具 ─────────────
  planItem(rng) {
    const s = this.sim, p = this.p, t = s.t, q = this.target;
    if (!p.slots.length || t < this.nextItem || has(p, 'chick', t)) return;
    const n = Math.floor(rng() * p.slots.length), it = p.slots[n], d = q ? this.dist(q) : 99;
    const los = q && s.world.clear(p.x, p.y + 0.7, p.z, q.x, q.y + 0.6, q.z);
    let ok = false;
    if (it.id === 'bomb') ok = d > 3 && d < 8.5;
    else if (it.id === 'freeze' || it.id === 'chick') ok = los && d > 1.5 && d < 8.5;
    else if (it.id === 'fence') ok = los && d > 2.4 && d < 5.5;
    else if (it.id === 'banana') ok = d < 6;
    else if (it.id === 'swap') ok = d < 13 && (p.hp <= HP_LOW || rng() < 0.15);
    else if (it.id === 'magnet') ok = p.arrows <= 3 && s.picks.filter((o) => o.k === 'arrow' && this.dist(o) < 9).length >= 2;
    if (!ok || rng() < 0.3) return;
    this.itemPlan = { n, id: it.id, until: t + 0.5 };
    this.nextItem = t + 1.5 + rng() * 3;
  }
  runItem(i) {
    const p = this.p, q = this.target, s = this.sim, pl = this.itemPlan;
    if (p.slots[pl.n]?.id !== pl.id) { this.itemPlan = null; return; }
    if (q) {
      const d = this.dist(q), lead = pl.id === 'bomb' ? 0.7 : d / 13;
      const x = q.x + q.vx * lead * 0.8, z = q.z + q.vz * lead * 0.8;
      i.yaw = Math.atan2(z - p.z, x - p.x) + (s.rng() - 0.5) * this.D.aim;
      i.dist = Math.hypot(x - p.x, z - p.z);
    }
    i.shoot = p.charge > 0;
    if (pl.n === 0) i.use = true; else i.use2 = true;
    this.itemPlan = null;
  }
  crawl(i) {
    let m = null, bd = 99;
    for (const q of this.mates()) if (!q.down && this.dist(q) < bd) { bd = this.dist(q); m = q; }
    if (m && bd > 0.8) { i.mx = (m.x - this.p.x) / bd; i.mz = (m.z - this.p.z) / bd; }
  }
}

/** 练习场的稻草人：dummy 站着不动，archer 定时慢慢射箭，mate 是等你去救的队友。 */
export class DummyBrain {
  constructor(sim, p, kind) { this.sim = sim; this.p = p; this.kind = kind; this.next = 3; }
  reset() { this.next = this.sim.t + 3; if (this.kind === 'mate') this.p.hp = 2; }
  think() {
    const { sim: s, p } = this, t = s.t, i = blank();
    i.yaw = p.yaw;
    if (!p.alive) return i;
    if (this.kind === 'mate') { if (p.hp === MAX_HP) p.hp = 2; } else if (t - p.hurtAt > 3) p.hp = MAX_HP;
    const q = s.players.find((o) => !o.bot && o.alive);
    if (!q) return i;
    const d = Math.hypot(q.x - p.x, q.z - p.z);
    if (d < 12) i.yaw = Math.atan2(q.z - p.z, q.x - p.x);
    if (p.home && Math.hypot(p.home.x - p.x, p.home.z - p.z) > 0.3) { i.mx = clamp(p.home.x - p.x, -1, 1); i.mz = clamp(p.home.z - p.z, -1, 1); }
    if (this.kind === 'archer') {
      p.arrows = 5;
      if (t > this.next && d < 11 && d > 2) {
        i.shoot = true;
        if (p.charge > 0.25) { i.shoot = false; this.next = t + 2.4; }
      }
    }
    return i;
  }
}
export { STEALTH };
