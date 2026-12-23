import * as THREE from '../../vendor/three.module.min.js';

const MAX = 900;
/** 小方块粒子池：一次绘制全部画完 */
export class Particles {
  constructor(scene) {
    const m = (this.m = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ depthWrite: false }), MAX));
    m.frustumCulled = false; m.renderOrder = 5;
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 3), 3);
    scene.add(m);
    this.p = Array.from({ length: MAX }, () => ({ life: 0 }));
    this.n = 0;
    this.c = new THREE.Color();
    this.mt = new THREE.Matrix4(); this.q = new THREE.Quaternion(); this.e = new THREE.Euler(); this.v = new THREE.Vector3(); this.s = new THREE.Vector3();
  }
  add(x, y, z, o = {}) {
    const i = (this.n = (this.n + 1) % MAX), p = this.p[i];
    p.x = x; p.y = y; p.z = z;
    p.vx = o.vx || 0; p.vy = o.vy || 0; p.vz = o.vz || 0;
    p.g = o.g ?? 9; p.drag = o.drag ?? 1.5; p.size = o.size ?? 0.09; p.max = p.life = o.life ?? 0.6; p.grow = o.grow || 0; p.floor = o.floor ?? 0.02;
    p.rot = Math.random() * 6; p.spin = (Math.random() - 0.5) * (o.spin ?? 10); p.sway = o.sway || 0;
    this.c.set(o.color || '#ffffff');
    this.m.instanceColor.setXYZ(i, this.c.r, this.c.g, this.c.b);
    this.m.instanceColor.needsUpdate = true;
  }
  /** 向四周炸开一把 */
  burst(x, y, z, n, colors, { speed = 4, up = 3, size = 0.09, life = 0.6, g = 9, dir, spread = Math.PI * 2, drag, grow } = {}) {
    for (let k = 0; k < n; k++) {
      const a = (dir ?? 0) + (Math.random() - 0.5) * spread, s = speed * (0.35 + Math.random() * 0.8);
      this.add(x, y, z, { vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: up * (0.3 + Math.random()), g, size: size * (0.6 + Math.random() * 0.8), life: life * (0.6 + Math.random() * 0.7), color: colors[(Math.random() * colors.length) | 0], drag, grow });
    }
  }
  update(dt) {
    const { m, mt, q, e, v, s } = this;
    for (let i = 0; i < MAX; i++) {
      const p = this.p[i];
      if (p.life <= 0) { if (!p.off) { mt.makeScale(0, 0, 0); m.setMatrixAt(i, mt); p.off = true; } continue; }
      p.off = false;
      p.life -= dt;
      const d = Math.exp(-p.drag * dt);
      p.vx *= d; p.vz *= d; p.vy -= p.g * dt;
      p.x += (p.vx + (p.sway ? Math.sin(p.life * 3 + p.rot) * p.sway : 0)) * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      if (p.y < p.floor) { p.y = p.floor; p.vy *= -0.35; p.vx *= 0.6; p.vz *= 0.6; }
      p.rot += p.spin * dt;
      const f = Math.min(1, (p.life / p.max) * 2.2), k = Math.max(0, p.size * f * (1 + p.grow * (1 - p.life / p.max)));
      m.setMatrixAt(i, mt.compose(v.set(p.x, p.y, p.z), q.setFromEuler(e.set(p.rot, p.rot * 0.7, 0)), s.set(k, k, k)));
    }
    m.instanceMatrix.needsUpdate = true;
  }
  clear() { for (const p of this.p) p.life = 0; }
}
