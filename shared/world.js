import { MAPS, expand, G, B } from './maps.js';
import { GRASS_REGROW, CRATE_RESPAWN } from './constants.js';

export const FENCE = { on: 4, off: 2.6, height: 1 };

/** 地形：高度场 + 树 + 草 + 电网。砖块、木箱、草会在对局中变化。 */
export class World {
  constructor(mapId, mode) {
    this.mapId = mapId;
    this.mode = mode;
    this.def = MAPS[mapId];
    const g = expand(mapId);
    this.w = g[0].length;
    this.h = g.length;
    const n = this.w * this.h;
    this.ground = new Uint8Array(n);
    this.block = new Uint8Array(n);
    this.height = new Uint8Array(n);
    this.grass = new Uint8Array(n); // 0 没有 1 长着 2 被砍了
    this.treeAt = new Uint8Array(n); // 1 树 2 灯笼 3 仙人掌
    this.trees = [];
    this.itemSpots = [];
    this.spawns = [[], []];
    this.fences = [];
    this.timers = new Map();
    this.sites = mode === 'bomb' ? this.def.sites.map((s) => ({ ...s })) : [];
    this.onChange = null;

    for (let z = 0; z < this.h; z++)
      for (let x = 0; x < this.w; x++) {
        const i = z * this.w + x;
        let c = g[z][x];
        const site = this.sites.some((s) => Math.hypot(s.x - x - 0.5, s.z - z - 0.5) < 2.3);
        if (site && !'.,ogiaz'.includes(c)) c = '.';
        if (site && c === 'g') c = '.';
        if (mode === 'practice' && z >= 12 && z <= 19 && x >= 3 && x <= 19) c = '.'; // 腾出摆道具的空地
        this.parse(c, i, x, z);
      }
    // 小路 / 木地板上的灯笼、电网、高台，脚下也是同一种地面
    for (let z = 0; z < this.h; z++)
      for (let x = 0; x < this.w; x++)
        if ('=|LpPkKC'.includes(g[z][x]) && [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([a, b]) => g[z + b]?.[x + a] === ',').length >= 1) this.ground[z * this.w + x] = G.alt;
    this.scanFences(g);
    this.init = { block: this.block.slice(), height: this.height.slice(), grass: this.grass.slice() };
  }

  parse(c, i, x, z) {
    const set = (b, h) => { this.block[i] = b; this.height[i] = h; };
    const tree = (kind, r, h) => {
      this.treeAt[i] = kind;
      this.trees.push({ x: x + 0.5, z: z + 0.5, r, h, kind });
    };
    switch (c) {
      case ',': this.ground[i] = G.alt; break;
      case 'g': this.grass[i] = 1; break;
      case 'T': tree(1, 0.34, 4); break;
      case 'L': tree(2, 0.26, 2.2); break;
      case 'x': tree(3, 0.32, 1.3); break;
      case '#': set(B.hard, 2); break;
      case 'B': set(B.brick, 2); break;
      case 'b': set(B.brick, 1); break;
      case 'C': set(B.crate, 1); break;
      case 'p': set(B.plateau, 1); break;
      case 'P': set(B.plateau, 2); break;
      case 'k': set(B.plateau, 1); this.itemSpots.push({ x: x + 0.5, z: z + 0.5 }); break;
      case 'K': set(B.plateau, 2); this.itemSpots.push({ x: x + 0.5, z: z + 0.5, top: true }); break;
      case 'w': this.ground[i] = G.water; break;
      case 'i': this.ground[i] = G.ice; break;
      case 'q': this.ground[i] = G.quick; break;
      case 'm': this.ground[i] = G.bounce; break;
      case 'o': this.itemSpots.push({ x: x + 0.5, z: z + 0.5 }); break;
      case 'a': this.spawns[0].push({ x: x + 0.5, z: z + 0.5 }); break;
      case 'z': this.spawns[1].push({ x: x + 0.5, z: z + 0.5 }); break;
    }
  }

  scanFences(g) {
    const site = (x, z) => (this.def && this.mode === 'practice' && z >= 12 && z <= 19) || this.sites.some((s) => Math.hypot(s.x - x - 0.5, s.z - z - 0.5) < 2.3);
    for (let z = 0; z < this.h; z++)
      for (let x = 0; x < this.w; x++) {
        if (g[z][x] === '=' && g[z][x - 1] !== '=') {
          let e = x;
          while (g[z][e + 1] === '=') e++;
          if (!site(x, z)) this.fences.push({ x1: x, z1: z + 0.5, x2: e + 1, z2: z + 0.5, ph: this.fences.length * 1.7 });
        }
        if (g[z][x] === '|' && (g[z - 1]?.[x] !== '|')) {
          let e = z;
          while (g[e + 1]?.[x] === '|') e++;
          if (!site(x, z)) this.fences.push({ x1: x + 0.5, z1: z, x2: x + 0.5, z2: e + 1, ph: this.fences.length * 1.7 });
        }
      }
  }

  idx(x, z) {
    const i = Math.floor(x), j = Math.floor(z);
    return i < 0 || j < 0 || i >= this.w || j >= this.h ? -1 : j * this.w + i;
  }
  H(x, z) {
    const i = this.idx(x, z);
    return i < 0 ? 99 : this.height[i];
  }
  G(x, z) {
    const i = this.idx(x, z);
    return i < 0 ? 0 : this.ground[i];
  }
  inGrass(x, y, z) {
    const i = this.idx(x, z);
    return i >= 0 && this.grass[i] === 1 && y < 0.6;
  }

  /** 电网状态：0 关，1 即将通电，2 通电 */
  fenceState(f, t) {
    if (f.until !== undefined) return 2;
    const c = (t + f.ph) % (FENCE.on + FENCE.off);
    if (c < FENCE.on) return 2;
    return c > FENCE.on + FENCE.off - 0.7 ? 1 : 0;
  }

  /** 站立高度：脚下（半径内）所有不高于 y+step 的格子里最高的那个。 */
  support(x, z, r, y) {
    let best = 0;
    for (const dx of [-r, r])
      for (const dz of [-r, r]) {
        const h = this.H(x + dx, z + dz);
        if (h <= y && h > best) best = h;
      }
    return best;
  }
  blocked(x, z, r, y) {
    for (const dx of [-r, r]) for (const dz of [-r, r]) if (this.H(x + dx, z + dz) > y) return true;
    return false;
  }

  /** 某点是否在实体里（飞行物用） */
  solid(x, y, z) {
    if (this.H(x, z) > y) return true;
    const i = this.idx(x, z);
    if (i >= 0 && this.treeAt[i]) {
      const t = this.treeAt[i];
      const r = t === 1 ? 0.3 : t === 2 ? 0.2 : 0.28;
      const h = t === 1 ? 4 : t === 2 ? 2.2 : 1.3;
      if (y < h && Math.hypot(x - Math.floor(x) - 0.5, z - Math.floor(z) - 0.5) < r) return true;
    }
    return false;
  }

  /** 两点之间有没有遮挡 */
  clear(x1, y1, z1, x2, y2, z2) {
    const d = Math.hypot(x2 - x1, z2 - z1);
    const n = Math.ceil(d / 0.22);
    for (let k = 1; k < n; k++) {
      const f = k / n;
      if (this.solid(x1 + (x2 - x1) * f, y1 + (y2 - y1) * f, z1 + (z2 - z1) * f)) return false;
    }
    return true;
  }

  change(i, now) {
    this.onChange?.([i, this.block[i], this.height[i], this.grass[i]], now);
  }
  cutGrass(i, now) {
    if (this.grass[i] !== 1) return false;
    this.grass[i] = 2;
    this.timers.set(i, now + GRASS_REGROW);
    this.change(i, now);
    return true;
  }
  breakBlock(i, now) {
    const b = this.block[i];
    if (b !== B.brick && b !== B.crate) return 0;
    this.block[i] = 0;
    this.height[i] = 0;
    if (b === B.crate) this.timers.set(i, now + CRATE_RESPAWN);
    this.change(i, now);
    return b;
  }
  /** 草长回来、木箱补货。occupied(i) 为真时延后，避免把人卡进箱子。 */
  tick(now, occupied) {
    for (const [i, t] of this.timers) {
      if (now < t) continue;
      if (this.init.block[i] === B.crate) {
        if (occupied(i)) { this.timers.set(i, now + 2); continue; }
        this.block[i] = B.crate;
        this.height[i] = 1;
      }
      if (this.init.grass[i]) this.grass[i] = 1;
      this.timers.delete(i);
      this.change(i, now);
    }
  }
  reset() {
    this.block.set(this.init.block);
    this.height.set(this.init.height);
    this.grass.set(this.init.grass);
    this.timers.clear();
  }
  diff() {
    const out = [];
    for (let i = 0; i < this.block.length; i++)
      if (this.block[i] !== this.init.block[i] || this.height[i] !== this.init.height[i] || this.grass[i] !== this.init.grass[i])
        out.push([i, this.block[i], this.height[i], this.grass[i]]);
    return out;
  }
  apply(list) {
    for (const [i, b, h, g] of list) {
      this.block[i] = b;
      this.height[i] = h;
      this.grass[i] = g;
    }
  }
}
