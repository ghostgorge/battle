import * as THREE from '../../vendor/three.module.min.js';
import * as M from './models.js';

const cache = new Map();
const geo = (k, f) => { if (!cache.has(k)) cache.set(k, f()); return cache.get(k); };
const parts = (id, dummy) => geo((dummy ? 'dummy' : 'c-') + id, () => (dummy ? M.dummyGeo() : M.characterParts(id)));

/** 隔行抽点：隐身、无敌闪烁、墙后透视都用这种像素风的“半透明” */
const DITHER = 'if(mod(floor(gl_FragCoord.x)+floor(gl_FragCoord.y),2.)<1.)discard;';
export function actorMaterial() {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, emissive: 0xffffff, emissiveIntensity: 0 });
  m.userData.fade = { value: 0 };
  m.onBeforeCompile = (s) => {
    s.uniforms.uFade = m.userData.fade;
    s.fragmentShader = 'uniform float uFade;\n' + s.fragmentShader.replace('void main() {', `void main() { if(uFade>.5){${DITHER}}`);
  };
  m.customProgramCacheKey = () => 'actor';
  return m;
}
function xrayMaterial(color) {
  const m = new THREE.MeshBasicMaterial({ color, depthFunc: THREE.GreaterDepth, depthWrite: false });
  m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('void main() {', `void main() {${DITHER}`); };
  m.customProgramCacheKey = () => 'xray';
  return m;
}
const TRAIL_FS = `uniform float R,arc,k,dir,op;uniform vec3 col;varying vec2 p;
  void main(){float r=length(p)/R;if(r>1.||r<.2)discard;float a=atan(p.x,p.y);if(abs(a)>arc*.5)discard;
  float head=(-.5+k)*arc;float b=arc>6.2?mod((head-a*dir),6.2832):head-a*dir;float len=min(arc*.8,2.4);
  if(b<0.||b>len)discard;float t=b/len;if(r<.34+.5*t)discard;
  vec3 c=r>.9-.05*t?vec3(1.):mix(vec3(1.),col,.35+t*.5);float al=(1.-t)*op;
  if(al<.75&&mod(floor(gl_FragCoord.x)+floor(gl_FragCoord.y),2.)<1.)discard;if(al<.22)discard;gl_FragColor=vec4(c,1.);}`;

const ease = (t) => 1 - (1 - t) ** 3;
const lerp = (a, b, t) => a + (b - a) * t;

export class Actor {
  constructor(scene, info) {
    this.info = info;
    const G = parts(info.char, info.dummy);
    const mat = (this.mat = actorMaterial());
    const xr = (this.xr = xrayMaterial(info.color));
    this.color = new THREE.Color(info.color);
    const root = (this.root = new THREE.Group());
    scene.add(root);
    const mesh = (g, parent, xray = true) => {
      const m = new THREE.Mesh(g, mat);
      m.castShadow = true; m.renderOrder = 2;
      parent.add(m);
      if (xray) { const x = new THREE.Mesh(g, xr); x.renderOrder = 1; m.add(x); (this.xm ??= []).push(x); }
      return m;
    };
    const grp = (parent, x = 0, y = 0, z = 0) => { const o = new THREE.Group(); o.position.set(x, y, z); parent.add(o); return o; };
    // 整个人微微后仰，让脸朝向镜头
    this.tiltG = grp(root); this.tiltG.rotation.x = 0;
    this.pivot = grp(this.tiltG);
    this.legL = mesh(G.leg, this.pivot); this.legL.position.set(0.11, 0.2, 0);
    this.legR = mesh(G.leg, this.pivot); this.legR.position.set(-0.11, 0.2, 0);
    this.torso = grp(this.pivot, 0, 0.18, 0);
    this.body = mesh(G.body, this.torso);
    this.head = grp(this.torso, 0, 0.36, 0);
    this.headM = mesh(G.head, this.head);
    this.armL = mesh(G.arm, this.torso); this.armL.position.set(0.27, 0.3, 0);
    this.armR = mesh(G.arm, this.torso); this.armR.position.set(-0.27, 0.3, 0);
    this.handL = grp(this.armL, 0, -0.22, 0.02);
    this.handR = grp(this.armR, 0, -0.22, 0.02);
    const add = (k, f, parent, x, y, z) => { const m = mesh(geo(k, f), parent, false); m.position.set(x || 0, y || 0, z || 0); return m; };
    this.sword = add('sword', M.swordGeo, this.handR);
    this.mallet = add('mallet', M.malletGeo, this.handR);
    this.bow = add('bow', M.bowGeo, this.handL);
    this.sling = add('sling', M.slingGeo, this.handL);
    this.nock = add('arrow', M.arrowGeo, this.handL, 0, 0, 0.12);
    // 队伍围巾
    this.scarfMat = new THREE.MeshLambertMaterial({ color: info.color, vertexColors: true });
    this.scarf = new THREE.Mesh(geo('scarf', M.scarfGeo), this.scarfMat);
    this.scarf.position.set(0, 0.35, 0); this.scarf.renderOrder = 2; this.scarf.castShadow = true;
    this.torso.add(this.scarf);
    // 穿戴
    this.wear = {
      armor: add('armor', M.armorGeo, this.torso), lion: add('mane', M.maneGeo, this.head), eagle: add('eagle', M.eagleGeo, this.head), dragon: add('dragon', M.dragonGeo, this.head),
      crown: add('crown', M.crownGeo, this.head, 0, 0.72, 0), shoeL: add('shoe', M.shoeGeo, this.legL), shoeR: add('shoe', M.shoeGeo, this.legR),
      wingL: add('wing', M.wingGeo, this.torso, 0.1, 0.26, -0.2), wingR: add('wing', M.wingGeo, this.torso, -0.1, 0.26, -0.2), c4: add('c4', M.c4Geo, this.torso, 0, 0.08, -0.32),
    };
    this.wear.c4.scale.setScalar(0.72);
    this.chick = add('chicken', M.chickenGeo, this.tiltG);
    // 冰块
    this.ice = new THREE.Mesh(geo('ice', () => new THREE.BoxGeometry(0.98, 1.36, 0.9)), new THREE.MeshLambertMaterial({ color: '#8fe4ff', transparent: true, opacity: 0.55, emissive: '#4ab8e8', emissiveIntensity: 0.35 }));
    this.ice.position.y = 0.68; this.ice.renderOrder = 3;
    root.add(this.ice);
    // 脚下的队伍圆环
    this.ringMat = new THREE.MeshBasicMaterial({ color: info.color, transparent: true, opacity: 0.9, depthWrite: false });
    this.ring = new THREE.Mesh(geo('ring', () => new THREE.RingGeometry(0.4, 0.52, 20).rotateX(-Math.PI / 2)), this.ringMat);
    this.ring.renderOrder = 1;
    scene.add(this.ring);
    // 刀光
    this.trailMat = new THREE.ShaderMaterial({
      uniforms: { R: { value: 1 }, arc: { value: 2 }, k: { value: 0 }, dir: { value: 1 }, op: { value: 1 }, col: { value: this.color.clone() } },
      vertexShader: 'varying vec2 p;void main(){p=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: TRAIL_FS, side: THREE.DoubleSide, depthWrite: false, transparent: true,
    });
    this.trail = new THREE.Mesh(geo('trail', () => new THREE.PlaneGeometry(9, 9).rotateX(-Math.PI / 2)), this.trailMat);
    this.trail.position.y = 0.55; this.trail.renderOrder = 4; this.trail.visible = false;
    root.add(this.trail);

    this.phase = Math.random() * 6; this.sq = 0; this.sqv = 0; this.swingT = 9; this.flash = 0; this.shotT = 9; this.air = 0; this.yaw = 0; this.seen = false; this.lean = 0;
  }
  swing(e) {
    this.sw = { c: e.c, r: e.r, a: e.a, m: e.m, dur: e.c === 2 ? 0.3 : e.m ? 0.3 : 0.2 };
    this.swingT = 0;
    const u = this.trailMat.uniforms;
    u.R.value = e.r + 0.12; u.arc.value = Math.min(e.a, 6.28); u.dir.value = e.c === 1 ? -1 : 1;
  }
  squash(v) { this.sqv += v; }

  update(p, dt, time, self) {
    const on = !!p.on && !p.hid;
    this.root.visible = on;
    this.ring.visible = on && p.y < 3;
    if (!on) { this.seen = false; return; }
    const fx = p.fx, chick = fx.chick > 0, down = p.dn > 0;
    if (!this.seen) { this.seen = true; this.yaw = p.a; }
    this.root.position.set(p.x, p.y, p.z);
    let d = p.a - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
    this.yaw += d * Math.min(1, dt * (self ? 40 : 18));
    this.root.rotation.y = Math.PI / 2 - this.yaw;
    // 后仰是相对镜头的，所以要按朝向分解到前后、左右两个轴
    const back = p.dn > 0 ? 0 : 0.24;
    this.tiltG.rotation.set(-back * Math.sin(this.yaw), 0, -back * Math.cos(this.yaw));
    this.ring.position.set(p.x, p.gy + 0.03, p.z);
    this.ringMat.opacity = p.g ? 0.9 : 0.5;
    this.ring.scale.setScalar(self ? 1.12 + Math.sin(time * 5) * 0.05 : 1);

    // 弹簧式压扁拉长
    this.sqv += (-this.sq * 190 - this.sqv * 15) * dt;
    this.sq += this.sqv * dt;
    const s = Math.max(-0.35, Math.min(0.35, this.sq));
    const sp = Math.hypot(p.vx, p.vz), run = Math.min(1, sp / 4.5), stun = fx.stun > 0 || fx.freeze > 0;
    if (!stun && p.g) this.phase += sp * dt * 2.7;
    const sn = Math.sin(this.phase), bob = p.g ? Math.abs(Math.cos(this.phase)) * 0.07 * run : 0;
    const breath = Math.sin(time * 2.6 + this.phase) * 0.012 * (1 - run);

    this.pivot.visible = !chick;
    this.chick.visible = chick;
    if (chick) {
      this.chick.position.y = Math.abs(sn) * 0.16 * run; this.chick.rotation.z = sn * 0.2 * run;
      this.chick.scale.set(1 - s * 0.5, 1 + s, 1 - s * 0.5);
    }
    this.pivot.scale.set(1 - s * 0.55, 1 + s + breath, 1 - s * 0.55);
    this.pivot.position.y = bob;

    // 跑动
    this.legL.rotation.x = p.g ? sn * 0.95 * run : -0.5; this.legR.rotation.x = p.g ? -sn * 0.95 * run : 0.6;
    this.legL.position.y = 0.2 + (p.g ? Math.max(0, sn) * 0.06 * run : 0.05); this.legR.position.y = 0.2 + (p.g ? Math.max(0, -sn) * 0.06 * run : 0.02);
    let aL = p.g ? -sn * 0.8 * run : -2.2, aR = p.g ? sn * 0.6 * run - 0.25 : -0.9, hR = -0.55, ty = 0, zL = p.g ? 0.1 : 0.5, zR = p.g ? -0.12 : -0.4;
    // 身体朝运动方向微微前倾
    const f = Math.cos(this.yaw) * p.vx + Math.sin(this.yaw) * p.vz;
    this.lean = lerp(this.lean, Math.max(-0.2, Math.min(0.24, f * 0.035)), Math.min(1, dt * 12));
    this.pivot.rotation.set(this.lean, 0, 0);

    // 拉弓
    this.shotT += dt;
    const ch = p.ch > 0;
    if (ch) { aL = -Math.PI / 2; aR = -1.35; ty = -0.5; hR = 1.2; zL = 0; }
    else if (this.shotT < 0.22) { aL = -Math.PI / 2 - 0.35 * (1 - this.shotT / 0.22); ty = -0.35; }
    this.nock.visible = ch;
    this.nock.position.z = 0.24 - p.ch * 0.2;
    this.bow.scale.set(1, 1 - p.ch * 0.12, 1 + p.ch * 0.8);

    // 挥砍
    this.swingT += dt;
    const w = this.sw;
    let tr = false;
    if (w && this.swingT < w.dur + 0.14) {
      const k = Math.min(1, this.swingT / w.dur), q = ease(k), rec = Math.max(0, (this.swingT - w.dur) / 0.14), hold = 1 - rec;
      aR = lerp(aR, -1.5, hold); hR = lerp(hR, 0, hold); zR = 0;
      if (w.c === 2) this.pivot.rotation.y = -Math.PI * 2 * q;
      else ty = (w.c === 1 ? -1 : 1) * lerp(-1.35, 1.35, q) * hold;
      if (w.m) { aR = lerp(-3, -0.9, q); }
      tr = k < 1 || this.swingT < w.dur + 0.06;
      const u = this.trailMat.uniforms;
      u.k.value = w.c === 2 ? 0.5 + q : 0.12 + q * 0.95; u.op.value = 1 - rec;
      if (w.c === 2) u.dir.value = -1;
    }
    this.trail.visible = tr && !chick;
    this.torso.rotation.y = ty;
    this.head.rotation.y = -ty * 0.7;
    this.head.rotation.x = (p.g ? 0 : -0.15) + Math.sin(this.phase * 2) * 0.03 * run;
    this.armL.rotation.set(aL, 0, zL); this.armR.rotation.set(aR, 0, zR);
    this.handL.rotation.x = -aL; this.handR.rotation.x = -aR + hR;

    // 倒地 / 滑倒 / 晕
    if (down) { this.pivot.rotation.set(-1.45, 0, 0); this.pivot.position.y = 0.18; }
    else if (fx.slip > 0) { this.pivot.rotation.set(-1.2, time * 12, 0); this.pivot.position.y = 0.2; }
    else if (fx.stun > 0.3) this.pivot.rotation.z = Math.sin(time * 14) * 0.16;

    // 装备
    const mal = fx.mallet > 0, W = this.wear, big = fx.crown > 0 ? 1.55 : fx.lion > 0 ? 1.5 : 1;
    this.sword.visible = !mal && !down; this.mallet.visible = mal && !down;
    this.sword.scale.set(big > 1 ? 1.5 : 1, big, big);
    this.bow.visible = !p.w && !down; this.sling.visible = !!p.w && !down;
    W.armor.visible = !!p.ar; W.lion.visible = fx.lion > 0; W.eagle.visible = fx.eagle > 0; W.dragon.visible = fx.dragon > 0; W.crown.visible = fx.crown > 0;
    W.shoeL.visible = W.shoeR.visible = fx.speed > 0; W.c4.visible = !!p.c4;
    W.wingL.visible = W.wingR.visible = fx.wings > 0;
    if (fx.wings > 0) { const a = Math.sin(time * (p.g ? 5 : 22)) * (p.g ? 0.25 : 0.75); W.wingL.rotation.set(0, 0.35, a + 0.2); W.wingR.rotation.set(0, Math.PI - 0.35, a + 0.2); }
    if (fx.crown > 0) { W.crown.position.y = 0.74 + Math.sin(time * 4) * 0.04; W.crown.rotation.y = time * 2; }
    this.scarf.rotation.y = Math.sin(time * 6 + this.phase) * 0.05 * (1 + run * 2);

    this.ice.visible = fx.freeze > 0;
    if (fx.freeze > 0) { const n = fx.freeze < 0.5 ? Math.sin(time * 60) * 0.03 : 0; this.ice.position.x = n; }
    // 受击闪白、无敌闪烁、潜行抽点
    this.flash = Math.max(0, this.flash - dt);
    this.mat.emissiveIntensity = this.flash > 0 ? 0.85 : 0;
    this.mat.userData.fade.value = p.st || (p.inv && Math.floor(time * 14) % 2) ? 1 : 0;
    this.scarf.visible = !(p.st && fx.cloak > 0);
    const showX = p.st ? self || p.mate : true;
    for (const x of this.xm) x.visible = showX;
  }
  dispose() {
    this.root.removeFromParent(); this.ring.removeFromParent();
    for (const m of [this.mat, this.xr, this.scarfMat, this.ringMat, this.trailMat, this.ice.material]) m.dispose();
  }
}
