import * as THREE from '../../vendor/three.module.min.js';
import { World } from '../../shared/world.js';
import { ITEMS } from '../../shared/constants.js';
import { Terrain, THEMES } from './terrain.js';
import { Particles } from './particles.js';
import { Actor } from './actor.js';
import * as M from './models.js';
import { boxes, iconGeometry } from './models.js';

const V = new THREE.Vector3();
const ARROWS = 110;
const CONFETTI = ['#ff4d6a', '#ffd23f', '#38a8ff', '#5ad16b', '#b39bff', '#ff8fcf'];

/** 把快照画成画面，把事件变成特效。不含任何规则。 */
export class Stage {
  constructor(px) {
    this.px = px;
    const s = (this.scene = new THREE.Scene());
    this.hemi = new THREE.HemisphereLight('#ffffff', '#a8d98a', 1.75);
    this.sun = new THREE.DirectionalLight('#fff3d6', 2.1);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const c = this.sun.shadow.camera;
    c.left = -20; c.right = 20; c.top = 18; c.bottom = -18; c.near = 1; c.far = 70;
    this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.03;
    s.add(this.hemi, this.sun, this.sun.target);
    this.fx = new Particles(s);
    this.actors = new Map();
    this.props = new Map();
    this.time = 0; this.shake = 0; this.focus = new THREE.Vector3(16, 0, 11); this.vel = new THREE.Vector3();
    this.lights = [];
    this.vox = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.glow = new THREE.MeshBasicMaterial({ vertexColors: true });
    const inst = (g, n) => { const m = new THREE.InstancedMesh(g, this.vox, n); m.castShadow = true; m.frustumCulled = false; m.count = 0; s.add(m); return m; };
    this.arrowM = inst(M.arrowGeo(), ARROWS);
    this.brokenM = inst(M.brokenGeo(), 50);
    // 掉落的箭脚下有个亮圈，方便小朋友找回来
    this.spotM = new THREE.InstancedMesh(new THREE.RingGeometry(0.2, 0.32, 12).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.75, depthWrite: false }), ARROWS);
    this.spotM.frustumCulled = false; this.spotM.count = 0; s.add(this.spotM);
    this.waves = [];
    this.waveGeo = new THREE.RingGeometry(0.82, 1, 28).rotateX(-Math.PI / 2);
    this.discGeo = new THREE.CircleGeometry(0.42, 16).rotateX(-Math.PI / 2);
    this.ringWall = null;
    this.rustles = [];
    this.bolt = 0;
  }

  setMap(mapId, mode) {
    this.terrain?.dispose();
    this.world = new World(mapId, mode);
    this.terrain = new Terrain(this.scene, this.world);
    const T = THEMES[this.world.def.theme];
    this.theme = T;
    this.scene.background = new THREE.Color(T.sky);
    this.hemi.color.set(T.hemi[0]); this.hemi.groundColor.set(T.hemi[1]);
    this.sun.color.set(T.sun);
    this.clear();
    this.focus.set(this.world.w / 2, 0, this.world.h / 2);
    this.ringWall?.removeFromParent(); this.ringWall = null;
  }
  clear() {
    for (const a of this.actors.values()) a.dispose();
    this.actors.clear();
    for (const p of this.props.values()) p.o.removeFromParent();
    this.props.clear();
    for (const w of this.waves) w.m.removeFromParent();
    this.waves = [];
    this.fx.clear();
  }
  setRoster(list) {
    const live = new Set(list.map((r) => r.id));
    for (const [id, a] of this.actors) if (!live.has(id)) { a.dispose(); this.actors.delete(id); }
    for (const r of list) {
      const a = this.actors.get(r.id);
      if (a && a.info.char === r.char && a.info.color === r.color) { a.info = r; continue; }
      a?.dispose();
      this.actors.set(r.id, new Actor(this.scene, r));
    }
  }
  applyTiles(list) { this.world.apply(list); for (const t of list) this.terrain.tile(t); }

  // ───────────── 每帧 ─────────────
  frame(S, dt, { self, look, simDt = dt } = {}) {
    this.time += simDt;
    const t = this.time, W = this.world;
    const push = this.terrain.push.value;
    let n = 0;
    for (const p of S.P) {
      const a = this.actors.get(p.id);
      if (!a) continue;
      if (p.on && !p.hid) p.gy = W.support(p.x, p.z, 0.2, p.y + 0.2);
      a.update(p, simDt, t, p.id === self);
      if (p.on && !p.hid && p.y < 0.7 && n < 9) push[n++].set(p.x, p.z, Math.min(1, 0.35 + Math.hypot(p.vx, p.vz) * 0.12), 0);
      if (p.on && !p.hid) this.ambientFx(p, a, simDt);
    }
    // 看不见的人走过草丛，只留下草的晃动
    this.rustles = this.rustles.filter((r) => t - r.t < 0.45);
    for (const r of this.rustles) if (n < 12) push[n++].set(r.x + Math.sin(t * 30) * 0.1, r.z, (1 - (t - r.t) / 0.45) * 0.9, 0);
    while (n < 12) push[n++].set(0, 0, 0, 0);

    this.drawArrows(S);
    this.drawProps(S, simDt);
    this.drawRing(S.ring);
    this.terrain.update(simDt, t, S.t, S.N);
    this.weather(simDt);
    this.fx.update(simDt);
    for (const w of this.waves) {
      w.t += simDt;
      const k = Math.min(1, w.t / w.d), q = 1 - (1 - k) ** 3;
      w.m.scale.setScalar(Math.max(0.01, w.r * q)); w.m.material.opacity = (1 - k) * 0.9;
      if (k >= 1) { w.m.removeFromParent(); w.m.material.dispose(); w.dead = true; }
    }
    this.waves = this.waves.filter((w) => !w.dead);

    if (look) {
      // 镜头略微看向准星方向，并在地图边缘收住
      const hx = Math.max(0, W.w / 2 + 2.5 - this.px.viewW / 2), [vh, dz] = this.px.frameZ(), hz = Math.max(0, W.h / 2 + 2.2 - vh / 2);
      const hr = Math.max(hx, this.px.pad.r ? W.w / 2 + 0.5 - this.px.viewW / 2 + this.px.pad.r / (this.px.ppu * this.px.s * this.px.css) : 0);
      const tx = W.w / 2 + Math.max(-hx, Math.min(hr, look.x - W.w / 2)), tz = W.h / 2 + Math.max(-hz, Math.min(hz, look.z - W.h / 2)) + dz;
      const k = 1 - Math.exp(-dt * (look.speed || 9));
      this.focus.x += (tx - this.focus.x) * k; this.focus.z += (tz - this.focus.z) * k; this.focus.y += ((look.y || 0) * 0.35 - this.focus.y) * k * 0.6;
    }
    this.shake = Math.max(0, this.shake - dt * 2.6);
    const m = this.shake * this.shake * 0.42;
    this.px.look(this.focus, (Math.random() - 0.5) * m, (Math.random() - 0.5) * m);
    this.sun.position.set(this.focus.x - 11, 26, this.focus.z + 13);
    this.sun.target.position.copy(this.focus);
    this.px.render(this.scene);
  }

  ambientFx(p, a, dt) {
    const fx = p.fx, r = Math.random, sp = Math.hypot(p.vx, p.vz), add = this.fx.add.bind(this.fx);
    a.dust = (a.dust || 0) - dt;
    if (p.g && sp > 3.5 && a.dust < 0) { a.dust = fx.speed ? 0.05 : 0.13; add(p.x, p.y + 0.05, p.z, { vx: -p.vx * 0.12, vz: -p.vz * 0.12, vy: 0.9, g: 2, size: 0.12, life: 0.35, grow: 0.8, color: fx.speed ? '#8fe9ff' : this.theme.base[1] }); }
    if (fx.crown > 0 && r() < dt * 26) { const q = this.time * 5 + r(); add(p.x + Math.cos(q) * 0.55, p.y + 0.3 + r() * 0.9, p.z + Math.sin(q) * 0.55, { vy: 1, g: -1, size: 0.1, life: 0.6, color: r() < 0.5 ? '#ffd23f' : '#b06bff' }); }
    if ((fx.lion > 0 || fx.eagle > 0 || fx.dragon > 0) && r() < dt * 9) add(p.x + (r() - 0.5) * 0.7, p.y + 0.2, p.z + (r() - 0.5) * 0.7, { vy: 1.4, g: -1, size: 0.08, life: 0.6, color: fx.lion > 0 ? '#ffb02e' : fx.eagle > 0 ? '#9db1ff' : '#7dea84' });
    if (fx.freeze > 0 && r() < dt * 10) add(p.x + (r() - 0.5), p.y + r() * 1.2, p.z + 0.4, { vy: 0.3, g: 0.6, size: 0.07, life: 0.6, color: '#ffffff' });
    if ((fx.stun > 0.25 || p.dn > 0) && r() < dt * 16) { const q = this.time * 8; add(p.x + Math.cos(q) * 0.4, p.y + (p.dn ? 0.7 : 1.35), p.z + Math.sin(q) * 0.4, { g: 0, size: 0.1, life: 0.3, color: '#ffe14d' }); }
    if (p.pr > 0.02 && r() < dt * 20) add(p.x + (r() - 0.5) * 0.7, p.y + 0.3, p.z + (r() - 0.5) * 0.7, { vy: 1.8, g: 0, size: 0.09, life: 0.5, color: '#7dffa0' });
    if (fx.wings > 0 && !p.g && r() < dt * 14) add(p.x, p.y + 0.3, p.z, { vy: -0.5, g: 1, size: 0.09, life: 0.5, color: '#ffffff' });
    if (p.ch >= 1 && r() < dt * 20) add(p.x + Math.cos(p.a) * 0.6, p.y + 0.75, p.z + Math.sin(p.a) * 0.6, { vx: (r() - 0.5) * 2, vz: (r() - 0.5) * 2, vy: 1, g: 0, size: 0.07, life: 0.25, color: '#fff7a8' });
    if (p.hp <= 2 && p.hp > 0 && !p.dn && r() < dt * 3) add(p.x, p.y + 1.2, p.z, { vy: 0.8, vx: (r() - 0.5), g: 3, size: 0.08, life: 0.5, color: '#8fd8ff' });
  }
  drawArrows(S) {
    const q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), m = new THREE.Matrix4(), s = new THREE.Vector3(1, 1, 1);
    let n = 0, b = 0, r = 0;
    for (const a of S.J) {
      if (a.k !== 'arrow' || n >= ARROWS) continue;
      e.set(-Math.atan2(a.v, 16), Math.PI / 2 - a.a, 0);
      s.setScalar(a.b ? 1.35 : 1.1);
      this.arrowM.setMatrixAt(n++, m.compose(V.set(a.x, a.y, a.z), q.setFromEuler(e), s));
      if (Math.random() < 0.7) this.fx.add(a.x - Math.cos(a.a) * 0.35, a.y, a.z - Math.sin(a.a) * 0.35, { g: 0, size: a.b ? 0.11 : 0.07, life: 0.22, color: a.b ? '#ffe14d' : '#ffffff' });
    }
    for (const o of S.I || []) {
      if (o.k === 'broken') { if (b < 50) this.brokenM.setMatrixAt(b++, m.compose(V.set(o.x, o.y + 0.02, o.z), q.setFromEuler(e.set(0, o.a, 0)), s.setScalar(1.15))); }
      else if (o.k === 'arrow' && n < ARROWS) {
        const lift = o.s ? 0 : 0.2;
        e.set(o.s ? 0.05 : 0.85, Math.PI / 2 - o.a, 0);
        this.arrowM.setMatrixAt(n++, m.compose(V.set(o.x, o.y + lift, o.z), q.setFromEuler(e), s.setScalar(1.05)));
        if (!o.s && r < ARROWS) this.spotM.setMatrixAt(r++, m.compose(V.set(o.x, o.y + 0.03, o.z), q.identity(), s.setScalar(1 + Math.sin(this.time * 5 + o.id) * 0.18)));
      }
    }
    this.arrowM.count = n; this.brokenM.count = b; this.spotM.count = r;
    for (const k of [this.arrowM, this.brokenM, this.spotM]) k.instanceMatrix.needsUpdate = true;
  }
  prop(key, make) {
    let p = this.props.get(key);
    if (!p) { p = { o: make(), t: this.time }; this.scene.add(p.o); this.props.set(key, p); }
    p.live = this.frameNo;
    return p;
  }
  drawProps(S, dt) {
    this.frameNo = (this.frameNo || 0) + 1;
    const t = this.time, mesh = (g, mat = this.vox) => { const m = new THREE.Mesh(g, mat); m.castShadow = mat === this.vox; return m; };
    const G = (this.geos ??= { bomb: M.bombGeo(), banana: M.bananaGeo(), c4: M.c4Geo(), pebble: boxes([[0, 0, 0, 0.17, 0.17, 0.17, '#8d97ad']]), fire: boxes([[0, 0, 0, 0.34, 0.34, 0.34, '#ff8f1f'], [0, 0, 0, 0.42, 0.2, 0.2, '#ffd23f'], [0, 0, 0, 0.2, 0.42, 0.2, '#ffd23f']]), freeze: iconGeometry('freeze'), chick: iconGeometry('chick') });
    for (const o of S.I || []) {
      if (o.k === 'arrow' || o.k === 'broken') continue;
      const p = this.prop('i' + o.id, () => {
        const g = new THREE.Group(), m = mesh(iconGeometry(o.k));
        const d = new THREE.Mesh(this.discGeo, new THREE.MeshBasicMaterial({ color: ITEMS[o.k].color, transparent: true, opacity: 0.55, depthWrite: false }));
        g.add(m, d); g.position.set(o.x, o.y, o.z);
        return g;
      });
      const [m, d] = p.o.children, a = Math.min(1, (t - p.t) * 4), blink = o.l < 4 && Math.floor(t * 8) % 2;
      p.o.position.set(o.x, o.y, o.z);
      // 正面朝镜头左右轻摆，小朋友一眼能认出是什么
      m.position.y = 0.66 + Math.sin(t * 3 + o.id) * 0.08; m.rotation.set(-0.5, Math.sin(t * 2 + o.id) * 0.38, 0);
      m.scale.setScalar((o.k === 'crown' ? 1.5 : 1.25) * a * (1 + 0.4 * Math.sin(a * Math.PI))); m.visible = !blink;
      d.position.y = 0.04; d.scale.setScalar(a * (1 + Math.sin(t * 4 + o.id) * 0.1));
      if (o.k === 'crown' && Math.random() < dt * 20) this.fx.add(o.x + (Math.random() - 0.5) * 0.8, o.y + 0.1, o.z + (Math.random() - 0.5) * 0.8, { vy: 2, g: 0, size: 0.09, life: 0.9, color: Math.random() < 0.5 ? '#ffd23f' : '#b06bff' });
    }
    for (const a of S.J) {
      if (a.k === 'arrow') continue;
      const p = this.prop('j' + a.id, () => mesh(G[a.k], a.k === 'fire' ? this.glow : this.vox));
      p.o.position.set(a.x, a.y, a.z); p.o.rotation.set(a.k === 'pebble' || a.k === 'fire' ? t * 12 : -0.4, a.k === 'pebble' ? t * 9 : 0, a.k === 'freeze' ? t * 9 : 0);
      const c = { pebble: ['#ffffff'], fire: ['#ff8f1f', '#ffd23f', '#ff5a4d'], freeze: ['#8fe9ff', '#ffffff'], chick: ['#ffe14d', '#fff7c2'] }[a.k];
      if (Math.random() < (a.k === 'pebble' ? 0.3 : 0.9)) this.fx.add(a.x + (Math.random() - 0.5) * 0.2, a.y, a.z, { vy: 0.5, g: 0, size: a.k === 'pebble' ? 0.06 : 0.12, life: 0.35, color: c[(Math.random() * c.length) | 0] });
    }
    for (const b of S.B) {
      const p = this.prop('b' + b.id, () => mesh(G.bomb));
      p.o.position.set(b.x, b.y, b.z);
      const k = b.f < 0.5 ? 1 + Math.sin(t * 40) * 0.14 : 1;
      p.o.scale.setScalar(1.15 * k); p.o.rotation.z = Math.sin(t * 12) * 0.25;
      this.fx.add(b.x + 0.04, b.y + 0.72, b.z, { vx: (Math.random() - 0.5) * 2, vy: 1.6, vz: (Math.random() - 0.5) * 2, size: 0.07, life: 0.25, color: Math.random() < 0.5 ? '#ffd23f' : '#ff8f1f' });
      const w = this.prop('bw' + b.id, () => { const m = new THREE.Mesh(this.waveGeo, new THREE.MeshBasicMaterial({ color: '#ff5a4d', transparent: true, opacity: 0.6, depthWrite: false })); m.scale.setScalar(2.7); return m; });
      w.o.position.set(b.x, this.world.support(b.x, b.z, 0.1, b.y + 0.3) + 0.05, b.z); w.o.material.opacity = 0.35 + Math.sin(t * 22) * 0.25;
    }
    for (const o of S.T) { const p = this.prop('t' + o.id, () => mesh(G.banana)); p.o.position.set(o.x, o.y, o.z); p.o.scale.setScalar(1.25 * Math.min(1, (t - p.t) * 6)); }
    const c = S.C;
    if (c && (c.s === 'dropped' || c.s === 'planted')) {
      const p = this.prop('c4', () => mesh(G.c4));
      p.o.position.set(c.x, c.y, c.z);
      const beat = c.s === 'planted' ? 1 + Math.max(0, Math.sin(t * (c.t < 8 ? 18 : 7))) * 0.12 : 1 + Math.sin(t * 5) * 0.05;
      p.o.scale.setScalar(1.35 * beat);
      if (c.s === 'planted' && Math.random() < dt * 24) this.fx.add(c.x, c.y + 0.8, c.z, { vx: (Math.random() - 0.5) * 2, vz: (Math.random() - 0.5) * 2, vy: 2.5, size: 0.08, life: 0.4, color: '#ff5a4d' });
    }
    for (const [k, p] of this.props) if (p.live !== this.frameNo) { p.o.removeFromParent(); p.o.traverse?.((o) => { if (o.material && o.material !== this.vox && o.material !== this.glow) o.material.dispose(); }); this.props.delete(k); }
  }
  /** 淘汰赛的收缩电圈 */
  drawRing(R) {
    if (!R) { if (this.ringWall) this.ringWall.visible = false; return; }
    if (!this.ringWall) {
      const c = document.createElement('canvas'); c.width = 256; c.height = 32;
      const x = c.getContext('2d');
      for (let k = 0; k < 3; k++) { let y = 16; for (let i = 0; i < 256; i += 3) { const ny = i > 246 ? 16 : Math.max(2, Math.min(29, y + (Math.random() - 0.5) * 13)); x.fillStyle = k ? '#ffe95c' : '#ffffff'; x.fillRect(i, Math.min(y, ny), 3, Math.abs(ny - y) + 2); y = ny; } }
      const tex = new THREE.CanvasTexture(c); tex.magFilter = tex.minFilter = THREE.NearestFilter; tex.generateMipmaps = false; tex.wrapS = THREE.RepeatWrapping; tex.repeat.set(12, 1);
      const g = (this.ringWall = new THREE.Group());
      const wall = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1.5, 72, 1, true), new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, depthWrite: false, alphaTest: 0.2 }));
      wall.position.y = 0.75;
      const out = new THREE.Mesh(new THREE.RingGeometry(1, 6, 72).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#8a5bff', transparent: true, opacity: 0.32, depthWrite: false }));
      out.position.y = 0.06;
      g.add(wall, out); this.scene.add(g);
      g.position.set(this.world.w / 2, 0, this.world.h / 2);
      this.ringTex = tex;
    }
    this.ringWall.visible = true;
    this.ringWall.scale.set(R, 1, R);
    this.ringTex.offset.x = Math.floor(this.time * 14) * 0.137;
  }
  weather(dt) {
    const id = this.world.def.theme, r = Math.random, f = this.focus, w = this.px.viewW, a = this.theme.air;
    const rate = { meadow: 3, desert: 5, snow: 26, forest: 5, dojo: 9 }[id];
    if (r() > dt * rate) return;
    const x = f.x + (r() - 0.5) * w, z = f.z + (r() - 0.5) * 18;
    if (id === 'snow') this.fx.add(x, 6 + r() * 3, z, { vy: -1.4, vx: 0.4, g: 0, drag: 0, sway: 0.8, size: 0.1, life: 5, color: a, spin: 2 });
    else if (id === 'dojo') this.fx.add(x, 5 + r() * 2, z, { vy: -0.9, vx: 0.9, g: 0, drag: 0, sway: 1.2, size: 0.12, life: 6, color: r() < 0.5 ? a : '#ffd6e6', spin: 4 });
    else if (id === 'desert') this.fx.add(x, 0.1 + r() * 0.4, z, { vx: 3, g: 0, drag: 0.2, size: 0.08, life: 1.6, color: a });
    else this.fx.add(x, 0.5 + r() * 1.6, z, { vy: 0.15, g: 0, drag: 0, sway: 0.7, size: 0.08, life: 3.5, color: a });
  }

  // ───────────── 特效 ─────────────
  wave(x, y, z, r, color, d = 0.4) {
    const m = new THREE.Mesh(this.waveGeo, new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false }));
    m.position.set(x, y + 0.06, z); m.renderOrder = 3;
    this.scene.add(m);
    this.waves.push({ m, r, d, t: 0 });
  }
  addShake(v, x, z) {
    const d = x === undefined ? 0 : Math.hypot(x - this.focus.x, z - this.focus.z);
    this.shake = Math.min(1.25, Math.max(this.shake, v * Math.max(0, 1 - d / 16)));
  }
  handle(e, self) {
    const f = this.fx, A = (id) => this.actors.get(id), r = Math.random;
    const vis = (id) => A(id)?.seen;
    switch (e.e) {
      case 'tile': this.applyTiles([e.c]); break;
      case 'round': this.world.reset(); this.terrain.resetTiles(); this.fx.clear(); break;
      case 'jump': A(e.p)?.squash(3.4); if (vis(e.p)) f.burst(e.x, e.y + 0.05, e.z, 5, [this.theme.base[1], '#ffffff'], { speed: 2, up: 1, g: 3, life: 0.35 }); break;
      case 'land': A(e.p)?.squash(-4.2); if (vis(e.p)) f.burst(e.x, e.y + 0.05, e.z, 7, [this.theme.base[1], '#ffffff'], { speed: 2.6, up: 0.8, g: 3, life: 0.35 }); break;
      case 'bounce': A(e.p)?.squash(5); this.terrain.bounceAt(e.x, e.z, this.time); this.wave(e.x, 0.4, e.z, 1.4, '#6bdcff'); f.burst(e.x, 0.5, e.z, 12, ['#6bdcff', '#ffffff'], { speed: 3, up: 4 }); break;
      case 'swing': A(e.p)?.swing(e); break;
      case 'shoot': { const a = A(e.p); if (a) { a.shotT = 0; a.squash(-1.2); } if (e.p === self) this.addShake(0.16 + e.c * 0.12); break; }
      case 'hit': {
        const a = A(e.v); if (a) { a.flash = 0.13; a.squash(-3.5); }
        const c = e.how === 'fence' || e.how === 'ring' ? ['#ffe14d', '#ffffff'] : ['#ff4d6a', '#ffffff', '#ffd23f'];
        f.burst(e.x, e.y + 0.7, e.z, 14, c, { speed: 5, up: 4, size: 0.12, life: 0.5 });
        this.star(e.x, e.y + 0.7, e.z);
        this.addShake(e.v === self ? 0.75 : e.by === self ? 0.5 : 0.18, e.x, e.z);
        break;
      }
      case 'block': { const a = A(e.v); a?.squash(-2); f.burst(e.x, e.y + 0.7, e.z, 18, ['#c9d5e6', '#ffffff', '#9fb0c8'], { speed: 5, up: 5, size: 0.14 }); this.addShake(0.35, e.x, e.z); break; }
      case 'clash': f.burst(e.x, e.y, e.z, 16, ['#ffffff', '#ffe14d', '#8fe9ff'], { speed: 7, up: 3, size: 0.08, life: 0.35, g: 4 }); this.star(e.x, e.y, e.z); this.addShake(0.45, e.x, e.z); break;
      case 'cut': f.burst(e.x, e.y, e.z, 9, e.k === 'arrow' ? ['#c98b52', '#ffffff', '#ff4d6a'] : ['#ffffff', '#8fe9ff'], { speed: 4, up: 3 }); this.addShake(e.p === self ? 0.3 : 0.1, e.x, e.z); break;
      case 'parry': f.burst(e.x, e.y, e.z, 20, ['#ffe14d', '#ffffff', '#ffb02e'], { speed: 7, up: 3, g: 3, life: 0.45 }); this.star(e.x, e.y, e.z, 1.5); this.wave(e.x, e.y, e.z, 1.6, '#ffe14d', 0.3); this.addShake(e.p === self ? 0.6 : 0.2, e.x, e.z); break;
      case 'stick': f.burst(e.x, Math.max(0.05, e.y), e.z, 4, [this.theme.base[1], '#e8d3b0'], { speed: 1.8, up: 2, life: 0.3 }); break;
      case 'puff': f.burst(e.x, e.y + 0.05, e.z, e.k === 'pebble' ? 4 : 12, e.k === 'freeze' ? ['#8fe9ff', '#ffffff'] : e.k === 'chick' ? ['#ffe14d', '#ffffff'] : ['#8d97ad', '#ffffff'], { speed: 2.4, up: 2, life: 0.35 }); break;
      case 'pick': f.burst(e.x, e.y + 0.3, e.z, e.k === 'arrow' || e.k === 'broken' ? 5 : 14, e.k === 'arrow' || e.k === 'broken' ? ['#ffffff', '#ffe14d'] : [ITEMS[e.k].color, '#ffffff', '#ffe14d'], { speed: 2.6, up: 4, life: 0.5 }); if (vis(e.p)) A(e.p).squash(1.6); break;
      case 'boom': this.boom(e.x, e.y, e.z, e.r); break;
      case 'burst': f.burst(e.x, e.y + 0.1, e.z, 22, ['#ff8f1f', '#ffd23f', '#ff5a4d', '#ffffff'], { speed: 5, up: 4, size: 0.15 }); this.wave(e.x, Math.max(0, e.y - 0.2), e.z, 1.6, '#ff8f1f', 0.3); this.addShake(0.3, e.x, e.z); break;
      case 'thud': f.burst(e.x, e.y + 0.05, e.z, 5, [this.theme.base[1]], { speed: 2, up: 1, life: 0.3 }); break;
      case 'grass': f.burst(e.x, 0.4, e.z, 12, this.theme.grass, { speed: 3, up: 4, size: 0.1, life: 0.7, g: 6 }); break;
      case 'crate': f.burst(e.x, 0.5, e.z, 20, ['#d99a55', '#a8692f', '#edb876'], { speed: 4, up: 5, size: 0.17, life: 0.7 }); this.addShake(0.2, e.x, e.z); break;
      case 'brick': f.burst(e.x, 0.6, e.z, 20, ['#ff8a6b', '#f2775a', '#ffe2c4'], { speed: 5, up: 6, size: 0.2, life: 0.8 }); break;
      case 'rustle': this.rustles.push({ x: e.x, z: e.z, t: this.time }); if (r() < 0.5) f.burst(e.x, 0.8, e.z, 2, this.theme.grass, { speed: 1.2, up: 2, life: 0.5, g: 5 }); break;
      case 'zap': f.burst(e.x, e.y + 0.6, e.z, 22, ['#ffe14d', '#ffffff', '#8fe9ff'], { speed: 6, up: 3, g: 0, size: 0.08, life: 0.35 }); break;
      case 'slip': f.burst(e.x, 0.2, e.z, 10, ['#ffe35c', '#ffffff'], { speed: 3, up: 4 }); break;
      case 'frozen': f.burst(e.x, e.y + 0.6, e.z, 24, ['#8fe9ff', '#ffffff', '#c9f7ff'], { speed: 4, up: 3, size: 0.13 }); this.wave(e.x, e.y, e.z, 1.5, '#8fe9ff'); break;
      case 'chicked': f.burst(e.x, e.y + 0.6, e.z, 26, ['#ffffff', '#ffe14d', '#ffe7b3'], { speed: 3.5, up: 3, size: 0.2, g: 2, grow: 0.6 }); break;
      case 'use': if (e.k !== 'bomb') f.burst(e.x, e.y + 0.6, e.z, 10, [ITEMS[e.k].color, '#ffffff'], { speed: 3, up: 3 }); if (vis(e.p)) A(e.p).squash(-1.6); if (e.k === 'magnet') this.wave(e.x, e.y, e.z, 9, '#ff4d4d', 0.6); break;
      case 'swap': for (const [x, y, z] of [[e.x, e.y, e.z], [e.x2, e.y2, e.z2]]) { f.burst(x, y + 0.6, z, 22, ['#ff7ad9', '#ffffff', '#b39bff'], { speed: 4, up: 4, size: 0.14, g: 2 }); this.wave(x, y, z, 1.5, '#ff7ad9'); } break;
      case 'heal': case 'revive': case 'thaw': { const a = A(e.v); if (!a) break; const p = a.root.position; a.squash(2.4); f.burst(p.x, p.y + 0.6, p.z, 22, ['#7dffa0', '#ffffff', '#ff8fb0'], { speed: 2.4, up: 5, g: 4, size: 0.13, life: 0.8 }); this.wave(p.x, p.y, p.z, 1.6, '#7dffa0', 0.5); break; }
      case 'out': { f.burst(e.x, e.y + 0.6, e.z, 34, [...CONFETTI, A(e.v)?.info.color || '#ffffff'], { speed: 6, up: 7, size: 0.17, life: 1, g: 11 }); f.burst(e.x, e.y + 0.4, e.z, 12, ['#ffffff'], { speed: 2, up: 2, size: 0.34, g: -1, life: 0.6, grow: 0.8 }); this.wave(e.x, e.y, e.z, 2, '#ffffff', 0.4); this.addShake(0.55, e.x, e.z); break; }
      case 'respawn': f.burst(e.x, 0.2, e.z, 20, ['#ffffff', '#8fe9ff', '#ffe14d'], { speed: 2, up: 7, g: 3, life: 0.8 }); this.wave(e.x, 0, e.z, 1.5, '#8fe9ff', 0.5); break;
      case 'spawnItem': f.burst(e.x, 0.4, e.z, 8, [ITEMS[e.k].color, '#ffffff'], { speed: 1.6, up: 3, life: 0.5 }); break;
      case 'planted': case 'defused': break;
      case 'c4boom': for (let k = 0; k < 5; k++) this.boom(e.x + (r() - 0.5) * 5, e.y, e.z + (r() - 0.5) * 5, 4); this.shake = 1.25; break;
      case 'over': this.party = this.time; break;
    }
  }
  star(x, y, z, s = 1) {
    // 命中时的十字闪光
    for (let k = 0; k < 8; k++) { const a = (k / 8) * 6.283; this.fx.add(x, y, z, { vx: Math.cos(a) * 9 * s, vy: Math.sin(a) * 9 * s, vz: 0.5, g: 0, drag: 9, size: 0.16 * s, life: 0.2, color: '#ffffff', spin: 0 }); }
  }
  boom(x, y, z, R) {
    const f = this.fx;
    f.burst(x, y + 0.4, z, 40, ['#ffd23f', '#ff8f1f', '#ff5a4d', '#ffffff'], { speed: R * 3.6, up: 6, size: 0.26, life: 0.55, g: 6, drag: 4 });
    f.burst(x, y + 0.5, z, 16, ['#ffffff', '#ffe9c2', '#d8c9e8'], { speed: R * 1.3, up: 3, size: 0.42, life: 0.8, g: -1, drag: 3, grow: 0.7 });
    f.burst(x, y + 0.5, z, 14, CONFETTI, { speed: 7, up: 9, size: 0.13, life: 1.1 });
    this.wave(x, y, z, R, '#ffd23f', 0.35); this.wave(x, y, z, R * 1.15, '#ffffff', 0.5);
    this.addShake(1, x, z);
  }
  confetti() {
    const f = this.focus, w = this.px.viewW;
    for (let k = 0; k < 3; k++) this.fx.add(f.x + (Math.random() - 0.5) * w, 8, f.z + (Math.random() - 0.5) * 14, { vy: -2, g: 1, drag: 0.4, sway: 1.5, size: 0.17, life: 3.2, color: CONFETTI[(Math.random() * 6) | 0], spin: 9 });
  }
}
