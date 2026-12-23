import {
  DT, MAX_HP, PHYS, SWORD, BOW, SLING, BOMB, TEAMPLAY, STEALTH, ITEMS, ITEM_IDS, HELD_SLOTS,
  CROWN, MODES, TEAM_COLORS, FFA_COLORS, CHARS, mulberry32, clamp, angDiff,
} from './constants.js';
import { World, FENCE } from './world.js';
import { stepMove, has, canAct } from './movement.js';
import { B, G } from './maps.js';
import { BotBrain, DummyBrain } from './bots.js';

const r2 = (v) => Math.round(v * 100) / 100;
const r3 = (v) => Math.round(v * 1000) / 1000;
export const emptyInput = () => ({ seq: 0, mx: 0, mz: 0, yaw: 0, dist: 6, jump: false, slash: false, shoot: false, use: false, use2: false, wep: 0 });
const newStats = () => ({ ko: 0, out: 0, cut: 0, parry: 0, save: 0, heal: 0, items: 0, ambush: 0, crown: 0, arrowsPicked: 0 });

/**
 * 整局游戏的权威状态。单机时在浏览器里跑，联网时在服务器上跑。
 * 每次 step() 前进 1/60 秒；发生的事写进 this.events，画面和声音只看事件和快照。
 */
export class Sim {
  constructor({ map = 'meadow', mode = 'dojo', teams = true, diff = 'normal', seed = 1, respawn, time } = {}) {
    this.cfg = { map, mode, teams: mode === 'bomb' || mode === 'practice' ? true : teams, diff };
    this.rules = { ...MODES[mode] };
    if (respawn) this.rules.respawn = respawn;
    if (time) this.rules.time = time;
    this.rng = mulberry32(seed);
    this.world = new World(map, mode);
    this.world.onChange = (c) => { this.emit('tile', { c }); this.worldVer++; };
    this.worldVer = 0;
    this.t = 0;
    this.tick = 0;
    this.players = [];
    this.proj = [];
    this.bombs = [];
    this.traps = []; // 香蕉皮
    this.picks = [];
    this.pickVer = 0;
    this.nets = []; // 玩家放的电网
    this.events = [];
    this.nextId = 1;
    this.phase = 'wait';
    this.phaseEnd = 0;
    this.round = 0;
    this.wins = [0, 0]; // 按队（或混战时按玩家 id）
    this.ffaWins = new Map();
    this.c4 = null;
    this.atk = 0;
    this.firstKo = false;
    this.spots = this.world.itemSpots.map((s) => ({ ...s, y: 0, next: 0, pick: 0 }));
  }

  emit(e, d = {}) { this.events.push({ e, ...d }); }
  rand(a, b) { return a + this.rng() * (b - a); }

  // ───────────── 玩家 ─────────────
  addPlayer({ id, name, char, team, bot = false, brain }) {
    const p = {
      id, name, char: CHARS.some((c) => c.id === char) ? char : 'fox', bot, team: 0, side: team || 0,
      x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, yaw: 0, ground: true, jbuf: 0, coy: 0, jumpHeld: false, rising: false,
      inp: emptyInput(), prev: emptyInput(), ack: 0, stats: newStats(), streak: 0, slow: 1,
    };
    this.players.push(p);
    this.assign();
    this.fresh(p);
    if (bot) p.brain = brain === 'dummy' || brain === 'archer' || brain === 'mate' ? new DummyBrain(this, p, brain) : new BotBrain(this, p);
    return p;
  }
  /** 混战时每人自成一队，这样所有“是不是队友”的判断都只看 team。 */
  assign() {
    this.players.forEach((p, i) => {
      p.team = this.cfg.teams ? p.side : 10 + i;
      p.color = this.cfg.teams ? TEAM_COLORS[p.side] : FFA_COLORS[i % FFA_COLORS.length];
    });
    this.rosterVer = (this.rosterVer || 0) + 1;
  }
  get(id) { return this.players.find((p) => p.id === id); }
  /** 真人离开时电脑接手，真人加入时接手电脑。 */
  toBot(id) {
    const p = this.get(id);
    if (!p) return;
    p.bot = true;
    p.brain = new BotBrain(this, p);
    this.rosterVer++;
  }
  takeOver(bot, { id, name, char }) {
    Object.assign(bot, { id, name, char, bot: false, brain: null, inp: emptyInput(), prev: emptyInput(), ack: 0 });
    this.rosterVer++;
    return bot;
  }
  roster() {
    return this.players.map((p) => ({ id: p.id, name: p.name, char: p.char, team: p.team, side: p.side, color: p.color, bot: p.bot, dummy: !!p.brain?.kind }));
  }

  fresh(p) {
    Object.assign(p, {
      hp: MAX_HP, alive: true, down: false, downUntil: 0, respawnAt: 0, armor: 0, fx: {},
      arrows: BOW.start, half: 0, weapon: 0, charge: 0, chargeT: 0, slots: [],
      swing: null, nextSwing: 0, lastSwing: -9, combo: 0, nextShot: 0,
      reveal: 0, inv: this.t + 1.5, hitBy: null, hitAt: -9, hurtAt: -9, burnAt: 0,
      healT: 0, healNext: 0, reviveT: 0, thawT: 0, c4: false, busy: false, act: 0, locked: false,
      vx: 0, vy: 0, vz: 0, ground: true, jbuf: 0, coy: 0, rising: false, lastRustle: 0, spawnAt: this.t,
    });
  }
  place(p) {
    const W = this.world;
    let list;
    if (this.cfg.mode === 'practice') list = p.home ? [p.home] : [{ x: 6.5, z: 11.5 }];
    else if (this.cfg.teams) {
      const side = this.cfg.mode === 'bomb' ? (p.side === this.atk ? 0 : 1) : p.side;
      list = W.spawns[side];
    } else list = [...W.spawns[0], ...W.spawns[1]];
    // 选离敌人最远、且没人站着的点
    let best = list[0], bs = -1e9;
    for (const s of list) {
      let score = this.rng() * 3;
      for (const q of this.players) {
        if (q === p || !q.alive || q.spawnAt === undefined) continue;
        const d = Math.hypot(q.x - s.x, q.z - s.z);
        if (d < 1) score -= 50;
        if (q.team !== p.team) score += Math.min(d, 14);
      }
      if (score > bs) { bs = score; best = s; }
    }
    p.x = best.x; p.z = best.z;
    p.y = W.H(best.x, best.z);
    p.yaw = Math.atan2(W.h / 2 - p.z, W.w / 2 - p.x);
  }

  // ───────────── 开局 / 回合 ─────────────
  start() {
    this.wins = [0, 0];
    this.ffaWins.clear();
    this.round = 0;
    for (const p of this.players) p.stats = newStats();
    this.startRound();
  }
  startRound() {
    this.round++;
    this.world.reset();
    this.proj = []; this.bombs = []; this.traps = []; this.nets = []; this.picks = [];
    this.pickVer++;
    this.firstKo = false;
    if (this.cfg.mode === 'bomb') this.atk = (this.round - 1) % 2;
    for (const p of this.players) p.spawnAt = undefined;
    for (const p of this.players) { this.fresh(p); this.place(p); p.brain?.reset?.(); }
    this.spots.forEach((s, i) => {
      s.pick = 0;
      s.y = this.world.H(s.x, s.z);
      s.next = this.t + (i % 2 ? 0.1 : this.rand(4, 9));
    });
    this.c4 = null;
    if (this.cfg.mode === 'bomb') {
      const atk = this.players.filter((p) => p.side === this.atk);
      const c = atk.find((p) => !p.bot) || atk[0];
      this.c4 = { state: 'carried', by: c.id, x: c.x, y: 0, z: c.z, prog: 0, t: 0 };
      c.c4 = true;
      this.botSite = this.rng() < 0.5 ? 0 : 1;
    }
    const practice = this.cfg.mode === 'practice';
    if (practice) this.layPractice();
    this.phase = 'count';
    this.phaseEnd = this.t + (practice ? 0.5 : 3);
    this.emit('round', { n: this.round, atk: this.atk, reset: 1 });
  }
  layPractice() {
    this.practice = ITEM_IDS.map((k, i) => ({ k, x: 4.5 + (i % 9) * 1.6, z: i < 9 ? 14.6 : 16.8, next: 0, pick: 0 }));
  }
  ring() {
    if (this.cfg.mode !== 'battle' || this.phase !== 'play') return 0;
    const e = this.t - this.playStart - this.rules.ringStart;
    if (e < -8) return 0;
    const f = clamp(e / this.rules.ringTime, 0, 1);
    return 19 + (4 - 19) * f;
  }
  endRound(team, why) {
    if (this.phase !== 'play') return;
    this.phase = 'roundEnd';
    this.phaseEnd = this.t + 3.6;
    this.roundWinner = team;
    let done = false;
    if (team != null) {
      if (this.cfg.teams) done = ++this.wins[team] >= this.rules.wins;
      else {
        const n = (this.ffaWins.get(team) || 0) + 1;
        this.ffaWins.set(team, n);
        done = n >= this.rules.wins;
      }
    }
    this.matchDone = done || this.round >= 9;
    this.emit('roundEnd', { w: team, why, done: this.matchDone });
  }
  endMatch() {
    this.phase = 'over';
    this.phaseEnd = this.t + 12;
    this.emit('over', { result: this.result() });
  }
  score(p) { return this.cfg.mode === 'dojo' ? p.stats.ko : this.ffaWins.get(p.team) || 0; }
  teamScore(s) {
    return this.cfg.mode === 'dojo' ? this.players.reduce((n, p) => n + (p.side === s ? p.stats.ko : 0), 0) : this.wins[s];
  }
  result() {
    let winner = null;
    if (this.cfg.teams) {
      const [a, b] = [this.teamScore(0), this.teamScore(1)];
      winner = a === b ? null : a > b ? 0 : 1;
    } else {
      const s = [...this.players].sort((a, b) => this.score(b) - this.score(a));
      winner = s.length > 1 && this.score(s[0]) === this.score(s[1]) ? null : s[0].team;
    }
    return {
      winner, teams: this.cfg.teams, mode: this.cfg.mode, score: [this.teamScore(0), this.teamScore(1)],
      rows: this.players.map((p) => ({ id: p.id, name: p.name, char: p.char, team: p.team, side: p.side, color: p.color, bot: p.bot, score: this.score(p), ...p.stats })),
    };
  }

  // ───────────── 主循环 ─────────────
  step() {
    this.t += DT;
    this.tick++;
    const t = this.t;
    if (this.phase === 'count' && t >= this.phaseEnd) {
      this.phase = 'play';
      this.playStart = t;
      this.phaseEnd = this.rules.time ? t + this.rules.time : 1e9;
      for (const p of this.players) p.inv = t + 1;
      this.emit('go');
    } else if (this.phase === 'roundEnd' && t >= this.phaseEnd) {
      if (this.matchDone) this.endMatch();
      else this.startRound();
    }
    this.world.tick(t, (i) => this.players.some((p) => p.alive && this.world.idx(p.x, p.z) === i) || this.players.some((p) => {
      const cx = (i % this.world.w) + 0.5, cz = Math.floor(i / this.world.w) + 0.5;
      return p.alive && Math.abs(p.x - cx) < 0.95 && Math.abs(p.z - cz) < 0.95;
    }));
    for (const p of this.players) if (p.brain) p.inp = p.brain.think(DT);
    for (const p of this.players) this.updatePlayer(p);
    this.separate();
    this.updateProjectiles();
    this.updateBombs();
    this.updateTraps();
    this.updatePicks();
    if (this.phase === 'play') {
      this.updateTeamplay();
      this.updateSpots();
      this.updateMode();
    }
  }

  updatePlayer(p) {
    const t = this.t, inp = p.inp, W = this.world;
    if (!p.alive) {
      if (this.rules.respawn && p.respawnAt && t >= p.respawnAt && this.phase === 'play') {
        const arrows = Math.max(p.arrows, BOW.start);
        this.fresh(p);
        p.arrows = arrows;
        this.place(p);
        this.emit('respawn', { p: p.id, x: r2(p.x), z: r2(p.z) });
      }
      p.prev = inp;
      return;
    }
    const act = canAct(p, t) && this.phase === 'play';
    p.locked = this.phase === 'count' || this.phase === 'over';
    if (canAct(p, t) || p.down) p.yaw = has(p, 'crown', t) ? inp.yaw + Math.PI : inp.yaw;
    p.weapon = inp.wep ? 1 : 0;
    p.slow = p.swing ? 0.72 : 1;

    // 装 / 拆炸弹优先于用道具
    p.busy = false;
    const acting = act && inp.use && this.tryObjective(p);
    p.busy = acting;
    if (!acting) p.act = 0;

    const armed = act && !has(p, 'chick', t) && !acting;
    if (armed) {
      if (inp.slash && t >= p.nextSwing) this.startSwing(p);
      this.updateRanged(p, inp);
      if (inp.use && !p.prev.use && !p.usedObjective) this.useItem(p, 0);
      if (inp.use2 && !p.prev.use2) this.useItem(p, 1);
    } else p.charge = 0;
    p.usedObjective = acting || (p.usedObjective && inp.use);

    if (p.swing) this.updateSwing(p);
    const evt = (e, q) => this.emit(e, { p: q.id, x: r2(q.x), y: r2(q.y), z: r2(q.z) });
    stepMove(p, inp, DT, W, t, evt);
    p.prev = { ...inp };
    p.ack = inp.seq;

    const sp = Math.hypot(p.vx, p.vz);
    // 高草里走动会沙沙响：敌人看不到你，但能看到草在晃
    if (W.inGrass(p.x, p.y, p.z) && sp > 2.2 && t > p.lastRustle) {
      p.lastRustle = t + 0.28;
      this.emit('rustle', { x: r2(p.x), z: r2(p.z), p: p.id });
    }
    this.hazards(p, t);
  }

  hazards(p, t) {
    const W = this.world;
    if (p.y < 1.1) {
      const ci = Math.floor(p.x), cj = Math.floor(p.z);
      for (let j = cj - 1; j <= cj + 1; j++)
        for (let i = ci - 1; i <= ci + 1; i++) {
          const k = W.idx(i, j);
          if (k >= 0 && W.treeAt[k] === 3 && Math.hypot(p.x - i - 0.5, p.z - j - 0.5) < 0.68)
            this.hurt(p, 1, null, 'cactus', p.x - i - 0.5, p.z - j - 0.5, 7);
        }
    }
    if (p.y < FENCE.height && t > p.inv && this.phase === 'play') {
      for (const f of W.fences) if (W.fenceState(f, t) === 2) this.zap(p, f, null);
      for (const f of this.nets) if (f.team !== p.team && t > f.born + 0.25) this.zap(p, f, f.owner);
    }
    const R = this.ring();
    if (R && t > p.burnAt) {
      if (Math.hypot(p.x - W.w / 2, p.z - W.h / 2) > R) {
        p.burnAt = t + 1.5;
        this.hurt(p, 1, null, 'ring', 0, 0, 0, { pierce: true });
      }
    }
  }
  zap(p, f, by) {
    const dx = f.x2 - f.x1, dz = f.z2 - f.z1, l2 = dx * dx + dz * dz;
    const u = clamp(((p.x - f.x1) * dx + (p.z - f.z1) * dz) / l2, 0, 1);
    const ox = p.x - f.x1 - dx * u, oz = p.z - f.z1 - dz * u, d = Math.hypot(ox, oz);
    if (d > PHYS.radius + 0.12) return;
    // 站在线上时往来的方向弹回去
    const kx = d > 0.02 ? ox : -p.vx, kz = d > 0.02 ? oz : -p.vz;
    this.emit('zap', { x: r2(p.x), y: r2(p.y), z: r2(p.z), p: p.id });
    if (this.hurt(p, 1, by, 'fence', kx, kz, 7.5) && p.alive) p.fx.stun = this.t + 0.6;
  }

  // ───────────── 近战 ─────────────
  startSwing(p) {
    const t = this.t;
    p.combo = t - p.lastSwing < SWORD.comboWindow ? (p.combo + 1) % 3 : 0;
    p.lastSwing = t;
    p.charge = 0;
    const mal = has(p, 'mallet', t), spin = p.combo === 2 && !mal;
    let range = SWORD.range, arc = SWORD.arc;
    if (has(p, 'lion', t)) { range *= 1.6; arc = 3.6; }
    if (has(p, 'crown', t)) range = Math.max(range, SWORD.range * CROWN.swordRange);
    if (mal) range *= 1.12;
    if (spin) arc = Math.PI * 2;
    p.swing = { t, range, arc, spin, mal, hit: new Set(), ambush: this.hidden(p), end: t + SWORD.windup + (spin ? 0.26 : SWORD.active) };
    p.nextSwing = t + (mal ? 0.62 : spin ? 0.62 : SWORD.cooldown);
    p.reveal = t + STEALTH.reveal;
    // 小小前冲，让砍击更跟手
    if (p.ground && !spin) { p.vx += Math.cos(p.yaw) * 3.4; p.vz += Math.sin(p.yaw) * 3.4; }
    this.emit('swing', { p: p.id, c: spin ? 2 : p.combo % 2, r: r2(range), a: r2(arc), m: mal ? 1 : 0 });
  }
  inArc(p, s, x, z, pad = 0) {
    const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz);
    if (d > s.range + pad) return false;
    return d < 0.35 || s.spin || Math.abs(angDiff(Math.atan2(dz, dx), p.yaw)) < s.arc / 2 + 0.12;
  }
  updateSwing(p) {
    const t = this.t, s = p.swing, W = this.world;
    if (t >= s.end || !canAct(p, t)) { p.swing = null; return; }
    // 斩箭 / 弹反 / 打飞炸弹：飞行物判定从挥刀瞬间就有效，不用等起手
    for (const a of this.proj) {
      if (a.dead || a.owner === p.id || a.team === p.team) continue;
      if (Math.abs(a.y - p.y - 0.65) > 1.15 || !this.inArc(p, s, a.x, a.z, 0.35)) continue;
      this.cutProjectile(p, s, a);
    }
    for (const b of this.bombs) {
      if (s.hit.has('b' + b.id) || Math.abs(b.y - p.y - 0.4) > 1.4 || !this.inArc(p, s, b.x, b.z, 0.3)) continue;
      s.hit.add('b' + b.id);
      b.vx = Math.cos(p.yaw) * 10; b.vz = Math.sin(p.yaw) * 10; b.vy = 5.5;
      b.owner = p.id; b.team = p.team; b.fuse = Math.max(b.fuse, 0.7);
      this.emit('clash', { x: r2(b.x), y: r2(b.y), z: r2(b.z) });
    }
    if (t < s.t + SWORD.windup) return;
    // 草和箱子
    const R = Math.ceil(s.range);
    for (let j = Math.floor(p.z) - R; j <= Math.floor(p.z) + R; j++)
      for (let i = Math.floor(p.x) - R; i <= Math.floor(p.x) + R; i++) {
        const k = W.idx(i, j);
        if (k < 0 || !(W.grass[k] === 1 || W.block[k] === B.crate)) continue;
        if (!this.inArc(p, s, i + 0.5, j + 0.5, -0.05)) continue;
        if (W.grass[k] === 1 && p.y < 0.7) { W.cutGrass(k, t); this.emit('grass', { x: i + 0.5, z: j + 0.5 }); }
        else if (W.block[k] === B.crate && Math.abs(p.y) < 1.3) this.smash(k);
      }
    // 人
    for (const q of this.players) {
      if (q === p || !q.alive || q.team === p.team || s.hit.has(q.id)) continue;
      if (Math.abs(q.y - p.y) > SWORD.reachY || !this.inArc(p, s, q.x, q.z, PHYS.radius)) continue;
      if (!W.clear(p.x, p.y + 0.6, p.z, q.x, q.y + 0.6, q.z)) continue;
      const o = q.swing;
      // 拼刀：双方都在挥砍且互相面对
      if (o && t >= o.t && !o.hit.has(p.id) && !s.mal && this.inArc(q, o, p.x, p.z, PHYS.radius)) {
        s.hit.add(q.id); o.hit.add(p.id);
        const a = Math.atan2(q.z - p.z, q.x - p.x), k = 7;
        p.vx = -Math.cos(a) * k; p.vz = -Math.sin(a) * k;
        q.vx = Math.cos(a) * k; q.vz = Math.sin(a) * k;
        p.fx.stun = q.fx.stun = t + 0.12;
        this.emit('clash', { x: r2((p.x + q.x) / 2), y: r2(p.y + 0.7), z: r2((p.z + q.z) / 2), a: p.id, b: q.id });
        continue;
      }
      s.hit.add(q.id);
      const amb = s.ambush && !q.down;
      const ok = this.hurt(q, SWORD.damage + (amb ? 1 : 0), p.id, s.mal ? 'mallet' : 'sword', q.x - p.x, q.z - p.z, SWORD.knock * (s.spin ? 1.4 : 1) * (s.mal ? 1.4 : 1));
      if (ok && amb) { p.stats.ambush++; this.emit('ambush', { p: p.id, v: q.id }); }
      if (ok && s.mal && q.alive) q.fx.stun = t + 1.3;
    }
  }
  cutProjectile(p, s, a) {
    const t = this.t;
    a.dead = true;
    const at = { x: r2(a.x), y: r2(a.y), z: r2(a.z), p: p.id };
    if (a.k !== 'arrow') { this.emit('cut', { ...at, k: a.k }); return; }
    if (t - s.t <= SWORD.windup + SWORD.parryWindow && !s.spin && Math.hypot(a.x - p.x, a.z - p.z) < SWORD.parryDist) {
      // 完美弹反：原路打回去，而且更快
      p.stats.parry++; p.stats.cut++;
      const sp = Math.min(24, Math.hypot(a.vx, a.vz) * 1.15);
      const from = this.get(a.owner);
      let ang = p.yaw;
      if (from?.alive) { const f = Math.atan2(from.z - p.z, from.x - p.x); if (Math.abs(angDiff(f, p.yaw)) < 1) ang = f; }
      this.proj.push({ ...a, id: this.nextId++, dead: false, x: p.x + Math.cos(ang) * 0.6, z: p.z + Math.sin(ang) * 0.6, y: p.y + BOW.spawnY, vx: Math.cos(ang) * sp, vz: Math.sin(ang) * sp, vy: 0.3, owner: p.id, team: p.team, born: t });
      this.emit('parry', at);
      return;
    }
    p.stats.cut++;
    this.emit('cut', { ...at, k: 'arrow' });
    // 斩断的箭落在地上：捡两截能修好一支
    if (!a.magic) this.drop('broken', a.x, a.y, a.z, { yaw: this.rand(0, 6.28) });
  }
  smash(k) {
    const W = this.world, x = (k % W.w) + 0.5, z = Math.floor(k / W.w) + 0.5;
    const b = W.breakBlock(k, this.t);
    if (!b) return;
    this.emit(b === B.crate ? 'crate' : 'brick', { x, z });
    if (b === B.crate && this.rng() < 0.55) this.drop(this.rollItem(false), x, 0.5, z, { life: 18 });
  }

  // ───────────── 远程 ─────────────
  ranged(p) { return p.arrows > 0 && p.weapon === 0 ? 'bow' : 'sling'; }
  updateRanged(p, inp) {
    const t = this.t;
    if (p.swing) { p.charge = 0; return; }
    if (this.ranged(p) === 'sling') {
      p.charge = 0;
      if (inp.shoot && t >= p.nextShot) this.fireSling(p);
      return;
    }
    if (inp.shoot && t >= p.nextShot) {
      if (!p.charge) { p.charge = 0.01; p.chargeT = t; }
      p.charge = clamp((t - p.chargeT) / BOW.chargeTime, 0.01, 1);
    } else if (!inp.shoot && p.charge > 0) this.fireBow(p);
  }
  fireBow(p) {
    const t = this.t, c = p.charge;
    p.charge = 0;
    p.nextShot = t + BOW.cooldown;
    p.arrows--;
    p.reveal = t + STEALTH.reveal;
    const crown = has(p, 'crown', t), eagle = has(p, 'eagle', t);
    const n = crown ? CROWN.arrows : eagle ? 3 : 1;
    let sp = BOW.minSpeed + (BOW.maxSpeed - BOW.minSpeed) * c;
    if (eagle) sp *= 1.3;
    if (crown) sp *= CROWN.bowSpeed;
    for (let i = 0; i < n; i++) {
      const a = p.yaw + (i - (n - 1) / 2) * 0.16;
      this.launch(p, 'arrow', a, sp, 0, { magic: i !== (n - 1) / 2, big: crown || eagle });
    }
    this.emit('shoot', { p: p.id, k: 'arrow', c: r2(c), n });
  }
  fireSling(p) {
    const t = this.t, dragon = has(p, 'dragon', t), crown = has(p, 'crown', t), eagle = has(p, 'eagle', t);
    p.nextShot = t + SLING.cooldown;
    p.reveal = t + STEALTH.reveal;
    const k = dragon ? 'fire' : 'pebble';
    const n = crown ? 3 : eagle ? 2 : 1;
    for (let i = 0; i < n; i++)
      this.launch(p, k, p.yaw + (i - (n - 1) / 2) * 0.2, SLING.speed * (dragon ? 1.35 : eagle || crown ? 1.25 : 1), 1.6, {});
    this.emit('shoot', { p: p.id, k, c: 1, n });
  }
  launch(p, k, ang, sp, vy, extra) {
    const c = Math.cos(ang), s = Math.sin(ang);
    this.proj.push({
      id: this.nextId++, k, x: p.x + c * 0.45, y: p.y + BOW.spawnY, z: p.z + s * 0.45,
      vx: c * sp, vy: vy + (k === 'arrow' ? 0.15 : 0), vz: s * sp, owner: p.id, team: p.team, born: this.t, ...extra,
    });
  }
  updateProjectiles() {
    const t = this.t, W = this.world;
    for (const a of this.proj) {
      if (a.dead) continue;
      const g = a.k === 'arrow' ? BOW.gravity : a.k === 'pebble' || a.k === 'fire' ? SLING.gravity : 0.6;
      a.vy -= g * DT;
      const n = Math.max(1, Math.ceil((Math.hypot(a.vx, a.vz) * DT) / 0.16));
      for (let i = 0; i < n && !a.dead; i++) {
        a.x += (a.vx * DT) / n; a.y += (a.vy * DT) / n; a.z += (a.vz * DT) / n;
        if (this.hitPlayers(a)) break;
        if (a.y <= 0.04 || W.solid(a.x, a.y, a.z)) this.landProjectile(a);
      }
      if (!a.dead && t - a.born > (a.k === 'arrow' ? 3 : 1.4)) {
        a.dead = true;
        if (a.k === 'fire') this.fireBurst(a);
      }
    }
    if (this.proj.some((a) => a.dead)) this.proj = this.proj.filter((a) => !a.dead);
  }
  hitPlayers(a) {
    for (const q of this.players) {
      if (!q.alive || q.team === a.team || (q.id === a.owner)) continue;
      if (Math.abs(a.y - q.y - 0.62) > 0.68 || Math.hypot(a.x - q.x, a.z - q.z) > PHYS.radius + (a.k === 'arrow' ? 0.14 : 0.24)) continue;
      a.dead = true;
      if (a.k === 'arrow') {
        this.hurt(q, BOW.damage, a.owner, 'arrow', a.vx, a.vz, 6);
        if (!a.magic) this.drop('arrow', q.x - a.vx * 0.02, q.y + 0.6, q.z - a.vz * 0.02, { yaw: Math.atan2(a.vz, a.vx) });
      } else if (a.k === 'pebble') this.hurt(q, SLING.damage, a.owner, 'pebble', a.vx, a.vz, 5);
      else if (a.k === 'fire') this.fireBurst(a);
      else if (a.k === 'freeze' || a.k === 'chick') this.hex(q, a.k, a.owner);
      return true;
    }
    return false;
  }
  hex(q, k, by) {
    const t = this.t;
    if (t < q.inv || q.down) return;
    if (q.armor) { q.armor = 0; q.inv = t + 0.5; this.emit('block', { v: q.id, x: r2(q.x), y: r2(q.y), z: r2(q.z) }); return; }
    q.fx[k] = t + (k === 'freeze' ? 2 : 3.5);
    q.reveal = q.fx[k];
    q.charge = 0; q.swing = null; q.hitBy = by; q.hitAt = t;
    if (q.c4 && k === 'chick') this.dropC4(q);
    this.emit(k === 'freeze' ? 'frozen' : 'chicked', { v: q.id, by, x: r2(q.x), y: r2(q.y), z: r2(q.z) });
  }
  fireBurst(a) {
    this.emit('burst', { x: r2(a.x), y: r2(a.y), z: r2(a.z) });
    for (const q of this.players) {
      if (!q.alive || q.team === a.team) continue;
      const dx = q.x - a.x, dz = q.z - a.z;
      if (Math.hypot(dx, dz) < 1.5 && Math.abs(q.y + 0.5 - a.y) < 1.4) this.hurt(q, SLING.damage + 1, a.owner, 'fire', dx, dz, 6);
    }
    const k = this.world.idx(a.x + Math.sign(a.vx) * 0.2, a.z + Math.sign(a.vz) * 0.2);
    if (k >= 0 && this.world.block[k] === B.crate) this.smash(k);
  }
  landProjectile(a) {
    a.dead = true;
    if (a.k === 'fire') return this.fireBurst(a);
    if (a.k !== 'arrow') return this.emit('puff', { x: r2(a.x), y: r2(Math.max(0, a.y)), z: r2(a.z), k: a.k });
    this.emit('stick', { x: r2(a.x), y: r2(a.y), z: r2(a.z) });
    if (a.magic) return;
    // 插在墙上 / 树上 / 地上，等人来拔
    const l = Math.hypot(a.vx, a.vz) || 1;
    const wall = a.y > 0.04;
    this.drop('arrow', a.x - (a.vx / l) * 0.14, Math.max(0, a.y), a.z - (a.vz / l) * 0.14, {
      yaw: Math.atan2(a.vz, a.vx), stuck: wall ? { x: a.x, y: a.y, z: a.z } : null, rest: !wall,
    });
  }

  // ───────────── 炸弹 / 陷阱 ─────────────
  updateBombs() {
    const W = this.world;
    for (const b of this.bombs) {
      b.fuse -= DT;
      b.vy -= 18 * DT;
      const nx = b.x + b.vx * DT, nz = b.z + b.vz * DT;
      if (W.solid(nx, b.y + 0.1, b.z)) b.vx *= -0.5; else b.x = nx;
      if (W.solid(b.x, b.y + 0.1, nz)) b.vz *= -0.5; else b.z = nz;
      b.y += b.vy * DT;
      const f = W.support(b.x, b.z, 0.12, b.y + 0.25);
      if (b.y < f) {
        b.y = f;
        if (b.vy < -3) this.emit('thud', { x: r2(b.x), y: r2(b.y), z: r2(b.z) });
        b.vy = b.vy < -3 ? -b.vy * 0.35 : 0;
        b.vx *= 0.5; b.vz *= 0.5;
      }
      if (b.fuse <= 0) { b.dead = true; this.explode(b.x, b.y, b.z, BOMB.radius, BOMB.damage, b.owner, b.team); }
    }
    this.bombs = this.bombs.filter((b) => !b.dead);
  }
  explode(x, y, z, R, dmg, owner, team) {
    const W = this.world;
    this.emit('boom', { x: r2(x), y: r2(y), z: r2(z), r: R });
    for (const q of this.players) {
      if (!q.alive) continue;
      const dx = q.x - x, dz = q.z - z, d = Math.hypot(dx, dz, (q.y - y) * 0.8);
      if (d > R + 0.2) continue;
      if (d > 1.1 && !W.clear(x, y + 0.5, z, q.x, q.y + 0.7, q.z)) continue; // 砖墙能挡爆炸
      const mate = q.team === team && q.id !== owner;
      if (mate) { q.vx += (dx / (d || 1)) * 5; q.vz += (dz / (d || 1)) * 5; continue; }
      this.hurt(q, dmg, owner, 'bomb', dx, dz, 11, { up: 6 });
    }
    for (let j = Math.floor(z - R); j <= z + R; j++)
      for (let i = Math.floor(x - R); i <= x + R; i++) {
        const k = W.idx(i, j);
        if (k < 0 || Math.hypot(i + 0.5 - x, j + 0.5 - z) > R * 0.85) continue;
        if (W.grass[k] === 1) { W.cutGrass(k, this.t); this.emit('grass', { x: i + 0.5, z: j + 0.5 }); }
        this.smash(k);
      }
    for (const o of this.traps) if (Math.hypot(o.x - x, o.z - z) < R) o.dead = true;
    for (const b of this.bombs) if (!b.dead && b.fuse > 0.12 && Math.hypot(b.x - x, b.z - z) < R) b.fuse = 0.12; // 连环爆
  }
  updateTraps() {
    const t = this.t;
    for (const o of this.traps) {
      if (t > o.end) { o.dead = true; continue; }
      if (t < o.born + 0.5) continue;
      for (const q of this.players) {
        if (!q.alive || q.down || t < q.inv || q.y > o.y + 0.35 || Math.hypot(q.x - o.x, q.z - o.z) > 0.6) continue;
        if (q.id === o.owner && t < o.born + 2) continue;
        o.dead = true;
        const sp = Math.hypot(q.vx, q.vz) || 1;
        const a = sp > 1 ? Math.atan2(q.vz, q.vx) : q.yaw;
        q.vx = Math.cos(a) * 9; q.vz = Math.sin(a) * 9;
        q.fx.stun = t + 0.95;
        q.fx.slip = t + 0.95;
        q.charge = 0; q.swing = null; q.reveal = t + 1.2;
        q.hitBy = o.owner; q.hitAt = t;
        this.emit('slip', { v: q.id, x: r2(o.x), z: r2(o.z) });
        break;
      }
    }
    if (this.traps.some((o) => o.dead)) this.traps = this.traps.filter((o) => !o.dead);
    if (this.nets.some((n) => t > n.until)) this.nets = this.nets.filter((n) => t <= n.until);
  }

  // ───────────── 受伤 / 倒地 / 复活 ─────────────
  hurt(v, dmg, by, how, kx = 0, kz = 0, knock = 6, { up = 2.8, pierce = false } = {}) {
    const t = this.t;
    if (!v.alive || this.phase !== 'play' || (t < v.inv && !pierce)) return false;
    const l = Math.hypot(kx, kz) || 1;
    const push = (k) => {
      if (!knock) return;
      v.vx = (kx / l) * k; v.vz = (kz / l) * k;
      v.vy = Math.max(v.vy, up); v.ground = false; v.coy = 0;
    };
    const at = { v: v.id, by, how, x: r2(v.x), y: r2(v.y), z: r2(v.z) };
    if (v.armor && !pierce) {
      v.armor = 0; v.inv = t + 0.7;
      push(knock * 0.7);
      this.emit('block', at);
      return false;
    }
    v.hp -= dmg;
    v.inv = t + 0.75;
    v.hurtAt = t;
    v.healT = 0; v.act = 0; v.charge = 0; v.swing = null;
    v.reveal = t + STEALTH.reveal;
    v.fx.freeze = 0; v.fx.chick = 0; // 挨打会提前解除定身和变鸡
    if (by && by !== v.id) { v.hitBy = by; v.hitAt = t; }
    push(knock);
    if (knock) v.fx.stun = Math.max(v.fx.stun || 0, t + 0.17);
    this.emit('hit', { ...at, d: dmg, hp: Math.max(0, v.hp) });
    if (this.cfg.mode === 'practice' && !v.bot) v.hp = Math.max(2, v.hp);
    if (v.hp <= 0) this.defeat(v, how);
    return true;
  }
  standing(team, except) { return this.players.some((q) => q !== except && q.team === team && q.alive && !q.down); }
  defeat(v, how) {
    v.hp = 0;
    const t = this.t;
    const credit = t - v.hitAt < 5 ? this.get(v.hitBy) : null;
    if (!v.down) this.creditKo(credit, v, how);
    if (this.cfg.teams && !this.rules.respawn && !v.down && this.standing(v.team, v)) {
      v.down = true;
      v.downUntil = t + TEAMPLAY.downTime;
      v.reviveT = 0;
      v.inv = t + 1.2;
      v.fx = {};
      v.reveal = 1e9;
      if (v.c4) this.dropC4(v);
      this.emit('down', { v: v.id });
      return;
    }
    this.kill(v);
    if (this.cfg.teams && !this.rules.respawn && !this.standing(v.team)) for (const q of this.players) if (q.team === v.team && q.down) this.kill(q);
  }
  creditKo(k, v, how) {
    v.stats.out++;
    v.streak = 0;
    const d = { v: v.id, k: null, how };
    if (k && k !== v && k.team !== v.team) {
      k.stats.ko++;
      k.streak++;
      d.k = k.id;
      k.multi = this.t - (k.lastKo ?? -99) < 6 ? (k.multi || 1) + 1 : 1;
      k.lastKo = this.t;
      d.multi = k.multi; d.streak = k.streak;
      if (!this.firstKo) { this.firstKo = true; d.first = 1; }
      if (has(k, 'crown', this.t)) k.stats.crown++;
    }
    this.emit('ko', d);
  }
  kill(v) {
    v.alive = false; v.down = false; v.hp = 0;
    v.swing = null; v.charge = 0; v.fx = {};
    if (v.c4) this.dropC4(v);
    const n = Math.min(3, v.arrows);
    for (let i = 0; i < n; i++) this.drop('arrow', v.x + this.rand(-0.7, 0.7), v.y + 0.6, v.z + this.rand(-0.7, 0.7), { yaw: this.rand(0, 6.28) });
    if (v.slots[0]) this.drop(v.slots[0].id, v.x, v.y + 0.6, v.z, { life: 14 });
    v.arrows = 0; v.slots = [];
    v.respawnAt = this.rules.respawn ? this.t + this.rules.respawn : 0;
    this.emit('out', { v: v.id, x: r2(v.x), y: r2(v.y), z: r2(v.z) });
  }
  updateTeamplay() {
    if (!this.cfg.teams) return;
    const t = this.t;
    for (const p of this.players) {
      if (!p.alive) continue;
      if (p.down && t > p.downUntil) { this.kill(p); this.emit('fade', { v: p.id }); continue; }
      let mate = null, bd = TEAMPLAY.touch;
      for (const q of this.players) {
        if (q === p || q.team !== p.team || !canAct(q, t)) continue;
        const d = Math.hypot(q.x - p.x, q.z - p.z);
        if (d < bd && Math.abs(q.y - p.y) < 1.2) { bd = d; mate = q; }
      }
      if (p.down) {
        p.reviveT = clamp(p.reviveT + (mate ? DT : -DT * 0.7), 0, 9);
        if (mate) p.downUntil += DT; // 救人时不掉倒计时
        if (p.reviveT >= TEAMPLAY.reviveTime) {
          Object.assign(p, { down: false, hp: 2, inv: t + 1.5, reviveT: 0, reveal: t, healNext: t + 2, hurtAt: t });
          mate.stats.save++;
          this.emit('revive', { v: p.id, by: mate.id });
        }
      } else if (has(p, 'freeze', t)) {
        p.thawT = mate ? p.thawT + DT : 0;
        if (p.thawT >= TEAMPLAY.thawTime) { p.fx.freeze = 0; p.thawT = 0; mate.stats.save++; this.emit('thaw', { v: p.id, by: mate.id }); }
      } else if (mate && p.hp < MAX_HP && t - p.hurtAt > TEAMPLAY.healQuiet && t > p.healNext) {
        p.healT += DT;
        if (p.healT >= TEAMPLAY.healTime) {
          p.healT = 0; p.healNext = t + TEAMPLAY.healCooldown;
          p.hp = Math.min(MAX_HP, p.hp + 2);
          mate.stats.heal++;
          this.emit('heal', { v: p.id, by: mate.id });
        }
      } else p.healT = Math.max(0, p.healT - DT * 2);
    }
  }
  separate() {
    const ps = this.players;
    for (let i = 0; i < ps.length; i++)
      for (let j = i + 1; j < ps.length; j++) {
        const a = ps[i], b = ps[j];
        if (!a.alive || !b.alive || Math.abs(a.y - b.y) > 0.9) continue;
        const dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz), m = PHYS.radius * 1.7;
        if (d >= m) continue;
        const nx = d > 0.001 ? dx / d : 1, nz = d > 0.001 ? dz / d : 0, k = (m - d) * 0.25;
        for (const [q, s] of [[a, -1], [b, 1]]) {
          const x = q.x + nx * k * s, z = q.z + nz * k * s;
          if (!this.world.blocked(x, z, PHYS.radius - 0.04, q.y + PHYS.stepUp)) { q.x = x; q.z = z; }
        }
      }
  }

  // ───────────── 潜行 ─────────────
  hidden(p) { return this.t > p.reveal && p.alive && !p.down && (has(p, 'cloak', this.t) || this.world.inGrass(p.x, p.y, p.z)); }
  /** viewer 能不能看见 target。快照按这个过滤，联网时藏起来的人根本不会发给对手。 */
  canSee(v, q) {
    if (!v || v === q || v.team === q.team || !v.alive) return true;
    if (!this.hidden(q)) return true;
    const d = Math.hypot(v.x - q.x, v.z - q.z);
    return d < (has(q, 'cloak', this.t) ? STEALTH.cloakSpot : STEALTH.spotRange);
  }

  // ───────────── 道具 ─────────────
  rollItem(top) {
    let list = ITEM_IDS;
    if (!this.cfg.teams) list = list.filter((k) => k !== 'x');
    const w = (k) => ITEMS[k].w * (top && (k === 'crown' || k === 'wings') ? 5 : 1);
    let r = this.rng() * list.reduce((s, k) => s + w(k), 0);
    for (const k of list) if ((r -= w(k)) <= 0) return k;
    return 'heart';
  }
  drop(k, x, y, z, extra = {}) {
    const W = this.world;
    x = clamp(x, 0.3, W.w - 0.3); z = clamp(z, 0.3, W.h - 0.3);
    const o = { id: this.nextId++, k, x, y, z, vy: 0, yaw: 0, born: this.t, life: 0, ...extra };
    this.picks.push(o);
    this.pickVer++;
    const arrows = this.picks.filter((q) => q.k === 'arrow' || q.k === 'broken');
    if (arrows.length > 46) arrows[0].dead = true;
    return o;
  }
  updateSpots() {
    const t = this.t;
    const list = this.practice || this.spots;
    for (const s of list) {
      if (s.pick) {
        if (!this.picks.some((o) => o.id === s.pick)) { s.pick = 0; s.next = t + (this.practice ? 2.5 : this.rand(8, 14)); }
        continue;
      }
      if (t < s.next) continue;
      const k = this.practice ? s.k : this.rollItem(s.top);
      s.pick = this.drop(k, s.x, (s.y || 0) + 0.02, s.z, { rest: true, life: this.practice ? 0 : 26 }).id;
      if (!this.practice) this.emit('spawnItem', { k, x: s.x, z: s.z });
    }
  }
  updatePicks() {
    const t = this.t, W = this.world;
    let dead = false;
    for (const o of this.picks) {
      if (o.dead || (o.life && t - o.born > o.life)) { o.dead = dead = true; continue; }
      if (o.pull) { // 磁铁吸过来
        const p = this.get(o.pull);
        if (!p?.alive || p.arrows >= BOW.max) { o.pull = null; o.stuck = null; o.rest = false; } else {
          const dx = p.x - o.x, dy = p.y + 0.6 - o.y, dz = p.z - o.z, d = Math.hypot(dx, dy, dz) || 1, s = Math.min(d, 15 * DT);
          o.x += (dx / d) * s; o.y += (dy / d) * s; o.z += (dz / d) * s;
          this.pickVer++;
        }
      } else if (o.stuck) {
        if (!W.solid(o.stuck.x, o.stuck.y, o.stuck.z)) { o.stuck = null; this.pickVer++; }
      } else if (!o.rest) {
        o.vy -= 16 * DT;
        o.y += o.vy * DT;
        const f = W.support(o.x, o.z, 0.05, o.y + 0.4);
        if (o.y <= f) { o.y = f; o.vy = 0; o.rest = true; }
        this.pickVer++;
      } else if (this.tick % 20 === 0 && o.y > 0.1 && W.support(o.x, o.z, 0.05, o.y + 0.1) < o.y - 0.1) { o.rest = false; }
      if (t - o.born < 0.35) continue;
      for (const p of this.players) {
        if (!p.alive || p.down || has(p, 'freeze', t) || p.brain?.kind) continue;
        const reach = o.k === 'arrow' || o.k === 'broken' ? 0.95 : 0.8;
        if (Math.abs(o.x - p.x) > reach || Math.abs(o.z - p.z) > reach || o.y - p.y > 1.9 || p.y - o.y > 1) continue;
        if (this.collect(p, o)) { o.dead = dead = true; break; }
      }
    }
    if (dead || this.picks.some((o) => o.dead)) { this.picks = this.picks.filter((o) => !o.dead); this.pickVer++; }
  }
  collect(p, o) {
    const t = this.t, k = o.k;
    const done = () => { this.emit('pick', { p: p.id, k, x: r2(o.x), y: r2(o.y), z: r2(o.z) }); return true; };
    if (k === 'arrow') {
      if (p.arrows >= BOW.max) return false;
      p.arrows++; p.stats.arrowsPicked++;
      return done();
    }
    if (k === 'broken') {
      if (p.arrows >= BOW.max) return false;
      if (++p.half >= 2) { p.half = 0; p.arrows++; this.emit('mend', { p: p.id }); }
      return done();
    }
    const it = ITEMS[k];
    if (it.kind === 'held') {
      const s = p.slots.find((q) => q.id === k);
      if (s) { if (s.n >= 4) return false; s.n = Math.min(4, s.n + it.uses); }
      else if (p.slots.length < HELD_SLOTS) p.slots.push({ id: k, n: it.uses });
      else return false;
      p.stats.items++;
      return done();
    }
    if (k === 'heart') { if (p.hp >= MAX_HP) return false; p.hp = Math.min(MAX_HP, p.hp + 2); }
    else if (k === 'arrows') { if (p.arrows >= BOW.max) return false; p.arrows = Math.min(BOW.max, p.arrows + 3); }
    else if (k === 'armor') { if (p.armor) return false; p.armor = 1; }
    else {
      // 三种变身互相替换，慢慢敲和风火鞋互相抵消；戴着王冠时不会被别的变身顶掉
      const forms = ['lion', 'eagle', 'dragon', 'crown'];
      if (k !== 'crown' && forms.includes(k) && has(p, 'crown', t)) return false;
      if (forms.includes(k)) for (const q of forms) p.fx[q] = 0;
      if (k === 'mallet') p.fx.speed = 0;
      if (k === 'speed') p.fx.mallet = 0;
      p.fx[k] = t + it.dur;
      if (k === 'cloak') p.reveal = t;
    }
    p.stats.items++;
    return done();
  }
  useItem(p, i) {
    const s = p.slots[i], t = this.t;
    if (!s) return;
    const c = Math.cos(p.yaw), n = Math.sin(p.yaw);
    let ok = true;
    switch (s.id) {
      case 'bomb': {
        const d = clamp(p.inp.dist, 1.5, BOMB.maxThrow), T = 0.88;
        this.bombs.push({ id: this.nextId++, x: p.x + c * 0.4, y: p.y + 0.9, z: p.z + n * 0.4, vx: (c * d) / T, vy: 6.9, vz: (n * d) / T, fuse: BOMB.fuse, owner: p.id, team: p.team });
        break;
      }
      case 'freeze': this.launch(p, 'freeze', p.yaw, 13, 0, {}); break;
      case 'chick': this.launch(p, 'chick', p.yaw, 12, 0, {}); break;
      case 'banana':
        this.traps.push({ id: this.nextId++, x: p.x - c * 0.7, z: p.z - n * 0.7, y: this.world.support(p.x - c * 0.7, p.z - n * 0.7, 0.1, p.y + 0.3), owner: p.id, team: p.team, born: t, end: t + 30 });
        break;
      case 'fence': {
        const cx = p.x + c * 1.5, cz = p.z + n * 1.5;
        this.nets.push({ id: this.nextId++, x1: cx - n * 1.7, z1: cz + c * 1.7, x2: cx + n * 1.7, z2: cz - c * 1.7, owner: p.id, team: p.team, born: t, until: t + 10 });
        break;
      }
      case 'swap': {
        let q = null, bd = 14;
        for (const o of this.players) {
          if (!o.alive || o.down || o.team === p.team || !this.canSee(p, o)) continue;
          const d = Math.hypot(o.x - p.x, o.z - p.z);
          if (d < bd) { bd = d; q = o; }
        }
        if (!q) { ok = false; this.emit('fail', { p: p.id, m: '附近没有对手' }); break; }
        [p.x, q.x] = [q.x, p.x]; [p.y, q.y] = [q.y, p.y]; [p.z, q.z] = [q.z, p.z];
        p.vx = p.vz = q.vx = q.vz = 0;
        q.fx.stun = t + 0.45; q.hitBy = p.id; q.hitAt = t;
        p.inv = Math.max(p.inv, t + 0.3);
        this.emit('swap', { a: p.id, b: q.id, x: r2(p.x), y: r2(p.y), z: r2(p.z), x2: r2(q.x), y2: r2(q.y), z2: r2(q.z) });
        break;
      }
      case 'magnet': {
        let m = BOW.max - p.arrows;
        const near = this.picks.filter((o) => o.k === 'arrow' && !o.pull && Math.hypot(o.x - p.x, o.z - p.z) < 10)
          .sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z));
        if (!near.length || !m) { ok = false; this.emit('fail', { p: p.id, m: m ? '附近没有掉落的箭' : '箭袋已经满了' }); break; }
        for (const o of near) if (m-- > 0) o.pull = p.id;
        break;
      }
    }
    if (!ok) return;
    if (s.id !== 'magnet') p.reveal = t + STEALTH.reveal;
    this.emit('use', { p: p.id, k: s.id, x: r2(p.x), y: r2(p.y), z: r2(p.z) });
    if (--s.n <= 0) p.slots.splice(i, 1);
  }

  // ───────────── 拆弹模式 ─────────────
  siteAt(p) { return this.world.sites.findIndex((s) => Math.hypot(s.x - p.x, s.z - p.z) < this.rules.siteR); }
  dropC4(p) {
    p.c4 = false;
    if (this.c4?.state === 'carried') Object.assign(this.c4, { state: 'dropped', by: null, x: p.x, z: p.z, y: this.world.support(p.x, p.z, 0.1, p.y + 0.2) });
    this.emit('c4drop', { p: p.id });
  }
  /** 按住互动键：进攻方在点内装弹，防守方在炸弹旁拆弹。返回是否正在进行。 */
  tryObjective(p) {
    const c = this.c4;
    if (!c || !p.ground || p.down) return false;
    if (c.state === 'carried' && p.c4) {
      const s = this.siteAt(p);
      if (s < 0) return false;
      p.act += DT / this.rules.plant;
      if (p.act >= 1) {
        p.act = 0; p.c4 = false;
        Object.assign(c, { state: 'planted', by: null, x: p.x, y: p.y, z: p.z, site: s, t: this.t + this.rules.fuse });
        this.phaseEnd = c.t;
        this.emit('planted', { p: p.id, s });
      }
      return true;
    }
    if (c.state === 'planted' && p.side !== this.atk && Math.hypot(c.x - p.x, c.z - p.z) < 1.5) {
      p.act += DT / this.rules.defuse;
      if (p.act >= 1) {
        c.state = 'defused';
        this.emit('defused', { p: p.id });
        p.stats.save++;
        this.endRound(1 - this.atk, 'defused');
      }
      return true;
    }
    return false;
  }

  updateMode() {
    const t = this.t, m = this.cfg.mode;
    if (m === 'dojo') {
      if (t >= this.phaseEnd) this.endMatch();
      return;
    }
    if (m === 'practice') return;
    const alive = new Set(this.players.filter((p) => p.alive).map((p) => p.team));
    if (m === 'battle') {
      if (alive.size <= 1) this.endRound([...alive][0] ?? null, 'ko');
      else if (t >= this.phaseEnd) {
        const hp = {};
        for (const p of this.players) hp[p.team] = (hp[p.team] || 0) + p.hp;
        const s = Object.entries(hp).sort((a, b) => b[1] - a[1]);
        this.endRound(s[0][1] === s[1][1] ? null : +s[0][0], 'time');
      }
      return;
    }
    const c = this.c4, def = 1 - this.atk;
    if (c.state === 'carried') { const p = this.get(c.by); if (p) { c.x = p.x; c.z = p.z; c.y = p.y; } }
    if (c.state === 'dropped')
      for (const p of this.players)
        if (p.alive && !p.down && p.side === this.atk && canAct(p, t) && Math.hypot(p.x - c.x, p.z - c.z) < 0.9) {
          p.c4 = true; c.state = 'carried'; c.by = p.id;
          this.emit('c4pick', { p: p.id });
          break;
        }
    if (c.state === 'planted') {
      if (t >= c.t) {
        c.state = 'boom';
        this.explode(c.x, c.y, c.z, 6, 6, null, null);
        this.emit('c4boom', { x: r2(c.x), y: r2(c.y), z: r2(c.z) });
        return this.endRound(this.atk, 'boom');
      }
      if (!alive.has(def)) this.endRound(this.atk, 'ko');
      return;
    }
    if (!alive.has(this.atk)) this.endRound(def, 'ko');
    else if (!alive.has(def)) this.endRound(this.atk, 'ko');
    else if (t >= this.phaseEnd) this.endRound(def, 'time');
  }

  // ───────────── 快照 ─────────────
  /** 给某个玩家看的状态。藏起来的敌人只留一个标记，不带位置。 */
  snapshot(viewer, { picks = true } = {}) {
    const t = this.t, me = this.get(viewer);
    const s = {
      t: r3(t), ph: this.phase, end: r2(Math.min(this.phaseEnd - t, 9999)), rd: this.round,
      sc: this.cfg.teams ? [this.teamScore(0), this.teamScore(1)] : null, atk: this.atk, ring: r2(this.ring()),
      P: this.players.map((p) => this.packPlayer(p, me)),
      J: this.proj.map((a) => ({ id: a.id, k: a.k, x: r2(a.x), y: r2(a.y), z: r2(a.z), a: r2(Math.atan2(a.vz, a.vx)), v: r2(a.vy), b: a.big ? 1 : 0 })),
      B: this.bombs.map((b) => ({ id: b.id, x: r2(b.x), y: r2(b.y), z: r2(b.z), f: r2(b.fuse) })),
      T: this.traps.map((o) => ({ id: o.id, x: r2(o.x), y: r2(o.y), z: r2(o.z) })),
      N: this.nets.map((n) => ({ id: n.id, x1: r2(n.x1), z1: r2(n.z1), x2: r2(n.x2), z2: r2(n.z2), tm: n.team, u: r2(n.until - t) })),
    };
    if (picks) s.I = this.picks.map((o) => ({ id: o.id, k: o.k, x: r2(o.x), y: r2(o.y), z: r2(o.z), a: r2(o.yaw), s: o.stuck ? 1 : 0, l: o.life ? r2(o.life - (t - o.born)) : 99 }));
    if (this.c4) s.C = { s: this.c4.state, x: r2(this.c4.x), y: r2(this.c4.y), z: r2(this.c4.z), t: this.c4.state === 'planted' ? r2(this.c4.t - t) : 0, by: me && me.side !== this.atk ? null : this.c4.by, hide: this.c4.state === 'carried' && me && me.side !== this.atk ? 1 : 0 };
    if (me) {
      s.me = {
        ack: me.ack, x: me.x, y: me.y, z: me.z, vx: me.vx, vy: me.vy, vz: me.vz, ground: me.ground, jbuf: me.jbuf, coy: me.coy,
        jumpHeld: me.jumpHeld, rising: me.rising, alive: me.alive, down: me.down, slow: me.slow, busy: me.busy, locked: me.locked,
        fx: { ...me.fx }, charge: me.charge, arrows: me.arrows, half: me.half, slots: me.slots.map((q) => ({ ...q })), hid: this.hidden(me) ? 1 : 0,
        back: me.respawnAt && !me.alive ? r2(me.respawnAt - t) : 0, site: this.c4 ? this.siteAt(me) : -1, rng: this.ranged(me), c4: me.c4 ? 1 : 0,
      };
    }
    return s;
  }
  packPlayer(p, me) {
    const base = { id: p.id, on: p.alive ? 1 : 0, sc: this.cfg.mode === 'dojo' || this.cfg.teams ? p.stats.ko : this.score(p) };
    if (p.alive && me && !this.canSee(me, p)) return { ...base, hid: 1 };
    const t = this.t, fx = {};
    for (const k in p.fx) if (p.fx[k] > t) fx[k] = r2(p.fx[k] - t);
    return {
      ...base, x: r3(p.x), y: r3(p.y), z: r3(p.z), a: r2(p.yaw), vx: r2(p.vx), vz: r2(p.vz), g: p.ground ? 1 : 0,
      hp: p.hp, ar: p.armor, dn: p.down ? r2(p.downUntil - t) : 0, fx, ch: r2(p.charge), w: this.ranged(p) === 'bow' ? 0 : 1,
      inv: p.inv > t ? 1 : 0, st: this.hidden(p) ? 1 : 0, c4: p.c4 && (!me || me.team === p.team) ? 1 : 0,
      pr: p.down ? r2(p.reviveT / TEAMPLAY.reviveTime) : p.act ? r2(p.act) : r2(p.healT / TEAMPLAY.healTime),
    };
  }
  /** 新加入的人需要的全量信息 */
  full(viewer) {
    return { cfg: this.cfg, roster: this.roster(), tiles: this.world.diff(), snap: this.snapshot(viewer) };
  }
}
