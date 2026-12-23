import * as THREE from '../../vendor/three.module.min.js';
import { ICONS, PAL } from './icons.js';

const col = new THREE.Color();

/**
 * 用一堆小方块拼出一个模型，合成一份几何体（顶点色）。
 * 每个方块：[x, y, z, 宽, 高, 深, 颜色, {rx,ry,rz}]，坐标是方块中心。
 */
export function boxes(list, jitter = 0) {
  const pos = [], nor = [], colr = [], uv = [], idx = [];
  const g = new THREE.BoxGeometry(1, 1, 1);
  const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv, I = g.index;
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), nm = new THREE.Matrix3();
  let base = 0;
  for (const [x, y, z, w, h, d, c, r] of list) {
    e.set(r?.rx || 0, r?.ry || 0, r?.rz || 0);
    m.compose(new THREE.Vector3(x, y, z), q.setFromEuler(e), new THREE.Vector3(w, h, d));
    nm.getNormalMatrix(m);
    col.set(c);
    if (jitter) col.offsetHSL(0, 0, (Math.random() - 0.5) * jitter);
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(m); pos.push(v.x, v.y, v.z);
      v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); nor.push(v.x, v.y, v.z);
      colr.push(col.r, col.g, col.b);
      const f = (i / 4) | 0, su = f < 2 ? d : w, sv = f === 2 || f === 3 ? d : h;
      uv.push(U.getX(i) * su + x, U.getY(i) * sv + y);
    }
    for (let i = 0; i < I.count; i++) idx.push(I.getX(i) + base);
    base += P.count;
  }
  const o = new THREE.BufferGeometry();
  o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  o.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  o.setAttribute('color', new THREE.Float32BufferAttribute(colr, 3));
  o.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  o.setIndex(idx);
  return o;
}

/** 12×12 图标挤出成立体像素块 */
const iconGeo = new Map();
export function iconGeometry(id, size = 0.78, depth = 0.12) {
  if (iconGeo.has(id)) return iconGeo.get(id);
  const g = ICONS[id], u = size / 12, list = [];
  g.forEach((r, j) => {
    for (let i = 0; i < 12; ) {
      const c = r[i];
      if (c === '.') { i++; continue; }
      let n = i; while (r[n] === c) n++;
      list.push([(i + (n - i) / 2 - 6) * u, (6 - j - 0.5) * u, 0, u * (n - i), u, depth, PAL[c]]);
      i = n;
    }
  });
  const geo = boxes(list);
  iconGeo.set(id, geo);
  return geo;
}

// ───────────── 角色 ─────────────
const EYE = '#2a2140';
/** 每个角色的配色和脸。身体比例相同，所以命中范围也完全一样。 */
const LOOK = {
  fox: { fur: '#ff8b3d', belly: '#fff3e0', limb: '#5b3a35', ear: 'tri', earIn: '#5b3a35', cheeks: '#fff3e0', nose: EYE, tail: 'fluffy', tip: '#fff3e0' },
  panda: { fur: '#fbfbfb', belly: '#fbfbfb', limb: '#3c3a4d', ear: 'round', earC: '#3c3a4d', patch: '#3c3a4d', nose: EYE, tail: 'dot', tailC: '#3c3a4d', chest: '#3c3a4d' },
  bunny: { fur: '#ffd3e2', belly: '#ffffff', limb: '#ffc0d6', ear: 'long', earIn: '#ff8fb5', nose: '#ff6f9f', tail: 'dot', tailC: '#ffffff', cheeks: '#ffffff' },
  frog: { fur: '#6fd65a', belly: '#e9f9b8', limb: '#57bd45', ear: 'eyes', mouth: '#2f7a2b', tail: '', cheeks: '#8ae673' },
  penguin: { fur: '#4767cf', belly: '#ffffff', limb: '#3b55b3', ear: '', face: '#ffffff', beak: '#ffa52e', foot: '#ffa52e', tail: 'dot', tailC: '#3b55b3' },
  dog: { fur: '#eeb064', belly: '#fff6e6', limb: '#e2a052', ear: 'tri', earIn: '#fff0dc', cheeks: '#fff6e6', nose: EYE, tail: 'curl', tip: '#fff6e6' },
  cat: { fur: '#a4abc4', belly: '#ffffff', limb: '#8e95b0', ear: 'tri', earIn: '#ffb3c8', cheeks: '#ffffff', nose: '#ff8fb0', stripe: '#7b829e', tail: 'thin', tip: '#ffffff' },
  dino: { fur: '#3fcbb6', belly: '#fdf3b8', limb: '#30b09d', ear: 'spikes', spike: '#ffcf3d', mouth: '#1f7f72', tail: 'dino', cheeks: '#5fe0cc' },
};

export function characterParts(id) {
  const L = LOOK[id] || LOOK.fox, f = L.fur;
  const head = [[0, 0.27, 0, 0.66, 0.54, 0.54, f], [0, 0.27, 0, 0.6, 0.46, 0.6, f]];
  const fz = 0.305;
  if (L.face) head.push([0, 0.22, 0.29, 0.5, 0.36, 0.06, L.face]);
  if (L.cheeks) head.push([0, 0.11, 0.3, 0.42, 0.18, 0.06, L.cheeks]);
  if (L.stripe) for (const x of [-0.12, 0, 0.12]) head.push([x, 0.5, 0.1, 0.05, 0.09, 0.4, L.stripe]);
  if (L.ear !== 'eyes') {
    for (const s of [-1, 1]) {
      if (L.patch) head.push([s * 0.17, 0.27, fz, 0.18, 0.2, 0.03, L.patch]);
      head.push([s * 0.16, 0.27, fz + 0.022, 0.085, 0.15, 0.03, L.patch ? '#ffffff' : EYE]);
      if (L.patch) head.push([s * 0.16, 0.26, fz + 0.035, 0.05, 0.1, 0.03, EYE]);
      else head.push([s * 0.16 + 0.018, 0.31, fz + 0.035, 0.035, 0.045, 0.03, '#ffffff']);
      head.push([s * 0.255, 0.155, fz + 0.012, 0.09, 0.05, 0.03, '#ff9db0']);
    }
  } else {
    for (const s of [-1, 1]) {
      head.push([s * 0.19, 0.56, 0.12, 0.23, 0.22, 0.24, f], [s * 0.19, 0.57, 0.245, 0.16, 0.16, 0.03, '#ffffff'], [s * 0.18, 0.56, 0.262, 0.085, 0.12, 0.03, EYE], [s * 0.255, 0.2, fz, 0.09, 0.05, 0.03, '#ff9db0']);
    }
  }
  if (L.nose) head.push([0, 0.18, 0.345, 0.08, 0.055, 0.05, L.nose]);
  if (L.beak) head.push([0, 0.17, 0.37, 0.17, 0.08, 0.14, L.beak]);
  if (L.mouth) head.push([0, 0.12, 0.337, 0.26, 0.035, 0.02, L.mouth]);
  for (const s of [-1, 1]) {
    if (L.ear === 'tri') head.push([s * 0.22, 0.58, -0.02, 0.2, 0.12, 0.14, f], [s * 0.235, 0.67, -0.02, 0.12, 0.1, 0.12, f], [s * 0.22, 0.585, 0.06, 0.1, 0.1, 0.03, L.earIn]);
    if (L.ear === 'round') head.push([s * 0.25, 0.56, -0.04, 0.2, 0.18, 0.12, L.earC]);
    if (L.ear === 'long') head.push([s * 0.15, 0.74, -0.04, 0.15, 0.46, 0.1, f, { rz: -s * 0.12 }], [s * 0.15, 0.74, 0.02, 0.07, 0.34, 0.03, L.earIn, { rz: -s * 0.12 }]);
  }
  if (L.ear === 'spikes') for (const [y, z, h] of [[0.6, 0.12, 0.14], [0.6, -0.08, 0.17], [0.48, -0.3, 0.14]]) head.push([0, y, z, 0.1, h, 0.13, L.spike]);

  const body = [[0, 0.18, 0, 0.42, 0.36, 0.3, f], [0, 0.17, 0.14, 0.28, 0.28, 0.05, L.belly]];
  if (L.chest) body.push([0, 0.28, 0, 0.44, 0.14, 0.32, L.chest]);
  if (L.tail === 'fluffy') body.push([0, 0.16, -0.26, 0.16, 0.16, 0.24, f], [0, 0.24, -0.42, 0.22, 0.22, 0.2, f], [0, 0.32, -0.52, 0.16, 0.16, 0.14, L.tip]);
  if (L.tail === 'dot') body.push([0, 0.12, -0.2, 0.15, 0.15, 0.12, L.tailC]);
  if (L.tail === 'curl') body.push([0, 0.28, -0.2, 0.13, 0.2, 0.12, f], [0, 0.37, -0.28, 0.13, 0.1, 0.16, L.tip]);
  if (L.tail === 'thin') body.push([0, 0.12, -0.24, 0.08, 0.08, 0.2, f], [0, 0.26, -0.34, 0.08, 0.32, 0.08, f], [0, 0.44, -0.34, 0.08, 0.08, 0.08, L.tip]);
  if (L.tail === 'dino') body.push([0, 0.1, -0.24, 0.22, 0.18, 0.2, f], [0, 0.07, -0.4, 0.14, 0.12, 0.18, f], [0, 0.22, -0.24, 0.07, 0.1, 0.1, L.spike], [0, 0.26, -0.17, 0.07, 0.12, 0.08, L.spike]);
  const arm = [[0, -0.11, 0, 0.13, 0.26, 0.15, L.limb]];
  const leg = [[0, -0.09, 0.0, 0.15, 0.2, 0.16, L.foot || L.limb], [0, -0.17, 0.04, 0.16, 0.06, 0.24, L.foot || L.limb]];
  return { head: boxes(head), body: boxes(body), arm: boxes(arm), leg: boxes(leg) };
}
export const scarfGeo = () => boxes([[0, 0, 0, 0.5, 0.11, 0.4, '#ffffff'], [0.12, -0.06, 0.2, 0.13, 0.16, 0.05, '#ffffff'], [-0.06, -0.02, -0.26, 0.15, 0.08, 0.16, '#ffffff'], [-0.08, -0.05, -0.38, 0.13, 0.07, 0.14, '#ffffff']]);

export const chickenGeo = () => boxes([
  [0, 0.3, 0, 0.44, 0.38, 0.52, '#fffaf0'], [0, 0.6, 0.16, 0.32, 0.36, 0.3, '#fffaf0'], [0, 0.82, 0.16, 0.08, 0.14, 0.2, '#ff4d5e'], [0, 0.58, 0.36, 0.13, 0.08, 0.14, '#ffb02e'], [0, 0.49, 0.33, 0.07, 0.1, 0.06, '#ff4d5e'],
  [0.1, 0.66, 0.31, 0.06, 0.08, 0.03, EYE], [-0.1, 0.66, 0.31, 0.06, 0.08, 0.03, EYE], [0, 0.44, -0.32, 0.26, 0.26, 0.16, '#ffe7b3'], [0.25, 0.32, 0, 0.06, 0.22, 0.32, '#ffe7b3'], [-0.25, 0.32, 0, 0.06, 0.22, 0.32, '#ffe7b3'],
  [0.1, 0.06, 0.02, 0.05, 0.14, 0.05, '#ffb02e'], [-0.1, 0.06, 0.02, 0.05, 0.14, 0.05, '#ffb02e'],
]);
export const dummyGeo = () => ({
  head: boxes([[0, 0.25, 0, 0.5, 0.46, 0.46, '#f3cf7c'], [0, 0.52, 0, 0.66, 0.07, 0.62, '#c98b3e'], [0, 0.62, 0, 0.36, 0.18, 0.36, '#c98b3e'], [0, 0.55, 0, 0.38, 0.06, 0.38, '#ff5a4d'], [0.12, 0.27, 0.24, 0.07, 0.07, 0.02, EYE], [-0.12, 0.27, 0.24, 0.07, 0.07, 0.02, EYE], [0, 0.13, 0.24, 0.2, 0.04, 0.02, EYE]]),
  body: boxes([[0, 0.18, 0, 0.44, 0.38, 0.34, '#f3cf7c'], [0, 0.16, 0, 0.46, 0.08, 0.36, '#ff5a4d'], [0, 0.2, 0.17, 0.2, 0.2, 0.04, '#ffffff'], [0, 0.2, 0.195, 0.1, 0.1, 0.02, '#ff5a4d']]),
  arm: boxes([[0, -0.1, 0, 0.12, 0.26, 0.12, '#e2b75a']]),
  leg: boxes([[0, -0.08, 0, 0.12, 0.24, 0.12, '#8a5a32']]),
});

// ───────────── 手持物 / 穿戴物（+z 为前方） ─────────────
export const swordGeo = () => boxes([
  [0, 0, -0.05, 0.07, 0.08, 0.2, '#8a4f2c'], [0, 0, 0.07, 0.09, 0.17, 0.05, '#ffcf3d'], [0, 0.01, 0.36, 0.05, 0.13, 0.52, '#e9f1fa'], [0, 0.05, 0.68, 0.05, 0.13, 0.16, '#e9f1fa'], [0, -0.05, 0.4, 0.055, 0.03, 0.56, '#a9bad1'], [0, 0.1, 0.72, 0.05, 0.07, 0.1, '#ffffff'],
]);
export const malletGeo = () => boxes([[0, 0, 0.18, 0.09, 0.09, 0.66, '#d9a662'], [0, 0, 0.62, 0.42, 0.36, 0.34, '#b5743f'], [0.22, 0, 0.62, 0.06, 0.42, 0.4, '#7a4a28'], [-0.22, 0, 0.62, 0.06, 0.42, 0.4, '#7a4a28']]);
export const bowGeo = () => boxes([[0, 0, 0.1, 0.07, 0.2, 0.08, '#7a4a28'], [0, 0.17, 0.07, 0.06, 0.16, 0.07, '#c27c41'], [0, -0.17, 0.07, 0.06, 0.16, 0.07, '#c27c41'], [0, 0.3, 0, 0.06, 0.14, 0.07, '#c27c41'], [0, -0.3, 0, 0.06, 0.14, 0.07, '#c27c41'], [0, 0, -0.03, 0.018, 0.66, 0.018, '#ffffff']]);
export const slingGeo = () => boxes([[0, -0.08, 0, 0.08, 0.24, 0.08, '#9a6236'], [0.11, 0.12, 0, 0.07, 0.2, 0.07, '#b5743f'], [-0.11, 0.12, 0, 0.07, 0.2, 0.07, '#b5743f'], [0, 0.04, 0, 0.26, 0.07, 0.08, '#b5743f'], [0, 0.18, -0.04, 0.2, 0.04, 0.03, '#ff4d6a']]);
export const arrowGeo = () => boxes([[0, 0, 0, 0.05, 0.05, 0.62, '#c98b52'], [0, 0, 0.34, 0.13, 0.05, 0.1, '#eef4fb'], [0, 0, 0.41, 0.07, 0.05, 0.08, '#ffffff'], [0, 0, 0.34, 0.05, 0.12, 0.1, '#eef4fb'], [0, 0, -0.27, 0.17, 0.03, 0.16, '#ff4d6a'], [0, 0, -0.27, 0.03, 0.17, 0.16, '#ff4d6a']]);
export const brokenGeo = () => boxes([[0.05, 0.03, 0.18, 0.05, 0.05, 0.22, '#c98b52', { ry: 0.5 }], [0.1, 0.03, 0.3, 0.13, 0.05, 0.1, '#eef4fb', { ry: 0.5 }], [-0.08, 0.03, -0.14, 0.05, 0.05, 0.24, '#c98b52', { ry: -0.6 }], [-0.03, 0.03, -0.26, 0.16, 0.05, 0.12, '#ff4d6a', { ry: -0.6 }]]);
export const bombGeo = () => boxes([[0, 0.22, 0, 0.34, 0.4, 0.34, '#4a4a66'], [0, 0.22, 0, 0.42, 0.3, 0.3, '#4a4a66'], [0, 0.22, 0, 0.3, 0.3, 0.42, '#4a4a66'], [-0.09, 0.32, 0.18, 0.09, 0.09, 0.04, '#ffffff'], [0, 0.45, 0, 0.12, 0.08, 0.12, '#8b8ba8'], [0.03, 0.54, 0, 0.04, 0.12, 0.04, '#e0c080']]);
export const c4Geo = () => boxes([[0, 0.2, 0, 0.62, 0.36, 0.4, '#ff4d5e'], [-0.18, 0.2, 0, 0.06, 0.38, 0.42, '#ffe9c2'], [0.18, 0.2, 0, 0.06, 0.38, 0.42, '#ffe9c2'], [0, 0.4, 0.02, 0.3, 0.08, 0.24, '#33284d'], [0, 0.45, 0.02, 0.22, 0.03, 0.14, '#5ad16b']]);
export const bananaGeo = () => boxes([[0, 0.05, 0, 0.14, 0.08, 0.14, '#ffe35c'], [0.15, 0.05, 0, 0.2, 0.05, 0.1, '#ffe35c', { rz: -0.3 }], [-0.15, 0.05, 0, 0.2, 0.05, 0.1, '#ffe35c', { rz: 0.3 }], [0, 0.05, 0.15, 0.1, 0.05, 0.2, '#ffe35c', { rx: 0.3 }], [0, 0.05, -0.15, 0.1, 0.05, 0.2, '#ffe35c', { rx: -0.3 }], [0, 0.17, 0, 0.09, 0.18, 0.09, '#fff3a8'], [0, 0.27, 0, 0.06, 0.05, 0.06, '#7a4a28']]);
export const wingGeo = () => boxes([[0.12, 0.05, 0, 0.24, 0.12, 0.06, '#ffffff'], [0.3, 0.1, 0, 0.2, 0.16, 0.05, '#ffffff'], [0.42, 0.02, 0, 0.1, 0.22, 0.05, '#e6f4ff'], [0.32, -0.06, 0, 0.12, 0.2, 0.05, '#e6f4ff'], [0.2, -0.08, 0, 0.12, 0.18, 0.05, '#cfeaff']]);
export const crownGeo = () => boxes([[0, 0, 0, 0.5, 0.12, 0.5, '#ffd23f'], ...[[-0.2, 0.2], [0.2, 0.2], [-0.2, -0.2], [0.2, -0.2]].map(([x, z]) => [x, 0.14, z, 0.1, 0.18, 0.1, '#ffd23f']), [0, 0.14, 0.21, 0.1, 0.16, 0.08, '#ffd23f'], [0, 0.02, 0.26, 0.1, 0.09, 0.04, '#ff4d6a'], [0.18, 0.02, 0.26, 0.07, 0.07, 0.04, '#38a8ff'], [-0.18, 0.02, 0.26, 0.07, 0.07, 0.04, '#5ad16b']]);
export const maneGeo = () => {
  const l = [];
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; l.push([Math.cos(a) * 0.41, 0.27 + Math.sin(a) * 0.37, 0.02, 0.2, 0.2, 0.3, i % 2 ? '#e06f12' : '#ff9f2e', { rz: a }]); }
  return boxes(l);
};
export const eagleGeo = () => boxes([[0, 0.55, -0.02, 0.56, 0.12, 0.5, '#ffffff'], [0, 0.46, 0.33, 0.2, 0.12, 0.16, '#ffb02e'], [0, 0.39, 0.4, 0.12, 0.08, 0.08, '#ff8f1f'], [0, 0.68, -0.1, 0.1, 0.18, 0.3, '#4f7dff'], [0.14, 0.64, -0.16, 0.08, 0.14, 0.24, '#7b9cff'], [-0.14, 0.64, -0.16, 0.08, 0.14, 0.24, '#7b9cff']]);
export const dragonGeo = () => boxes([[0, 0.53, -0.02, 0.6, 0.14, 0.52, '#4fd06a'], [0.24, 0.68, -0.05, 0.09, 0.24, 0.09, '#ffd23f', { rz: -0.3 }], [-0.24, 0.68, -0.05, 0.09, 0.24, 0.09, '#ffd23f', { rz: 0.3 }], [0, 0.64, 0.08, 0.1, 0.12, 0.14, '#ff6a4d'], [0, 0.62, -0.18, 0.1, 0.12, 0.14, '#ff6a4d'], [0.32, 0.4, -0.1, 0.08, 0.3, 0.3, '#4fd06a'], [-0.32, 0.4, -0.1, 0.08, 0.3, 0.3, '#4fd06a']]);
export const armorGeo = () => boxes([[0, 0.2, 0.0, 0.5, 0.3, 0.4, '#c9d5e6'], [0, 0.22, 0.21, 0.14, 0.14, 0.03, '#ffd23f'], [0.27, 0.32, 0, 0.18, 0.12, 0.3, '#9fb0c8'], [-0.27, 0.32, 0, 0.18, 0.12, 0.3, '#9fb0c8']]);
export const shoeGeo = () => boxes([[0, -0.16, 0.05, 0.19, 0.11, 0.28, '#38a8ff'], [0, -0.21, 0.05, 0.2, 0.04, 0.3, '#ffd23f'], [0, -0.1, -0.12, 0.05, 0.12, 0.14, '#ffffff']]);

// ───────────── 场景 ─────────────
export function treeGeo(theme) {
  const l = [];
  const leaf = (x, y, z, w, h, d, c) => l.push([x, y, z, w, h, d, c]);
  if (theme === 'meadow') {
    l.push([0, 0.55, 0, 0.36, 1.1, 0.36, '#9a6236'], [0, 0.06, 0, 0.5, 0.12, 0.5, '#865230']);
    leaf(0, 1.5, 0, 1.5, 0.7, 1.4, '#46b84b'); leaf(0, 1.95, 0, 1.15, 0.5, 1.1, '#5fd058'); leaf(-0.1, 2.3, 0, 0.7, 0.3, 0.7, '#7ee068'); leaf(0.45, 1.3, 0.45, 0.6, 0.4, 0.5, '#3da544');
    l.push([0.5, 1.45, 0.72, 0.13, 0.13, 0.06, '#ff5a5a'], [-0.35, 1.65, 0.72, 0.13, 0.13, 0.06, '#ff5a5a'], [0.05, 1.3, 0.72, 0.13, 0.13, 0.06, '#ff5a5a']);
  } else if (theme === 'desert') {
    for (let i = 0; i < 6; i++) l.push([Math.sin(i * 0.5) * 0.08, 0.18 + i * 0.32, 0, 0.32 - i * 0.02, 0.3, 0.32 - i * 0.02, i % 2 ? '#c98d4b' : '#b27a3e']);
    for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.283; for (let k = 0; k < 3; k++) l.push([Math.cos(a) * (0.3 + k * 0.32), 2.15 - k * k * 0.13, Math.sin(a) * (0.3 + k * 0.32), 0.38, 0.1, 0.24, k === 1 ? '#5fca4e' : '#44b04a', { ry: -a }]); }
    l.push([0.14, 1.98, 0.16, 0.18, 0.18, 0.18, '#8a4f2c'], [-0.16, 1.98, 0.12, 0.18, 0.18, 0.18, '#8a4f2c']);
  } else if (theme === 'snow') {
    l.push([0, 0.35, 0, 0.3, 0.7, 0.3, '#8a5a3c']);
    [[0.85, 1.4], [1.35, 1.1], [1.82, 0.78], [2.22, 0.42]].forEach(([y, w], i) => { leaf(0, y, 0, w, 0.36, w, ['#2f9a86', '#36a892', '#40b89f', '#4cc7ad'][i]); leaf(0, y + 0.2, 0, w * 0.86, 0.1, w * 0.86, '#ffffff'); });
    l.push([0, 2.5, 0, 0.2, 0.16, 0.2, '#ffffff']);
  } else if (theme === 'forest') {
    // 大蘑菇树
    l.push([0, 0.65, 0, 0.42, 1.3, 0.42, '#fff1dc'], [0, 0.08, 0, 0.56, 0.16, 0.56, '#e8d3b8'], [0, 1.18, 0, 0.62, 0.1, 0.62, '#f2dcc0']);
    leaf(0, 1.48, 0, 1.55, 0.42, 1.45, '#ff5d6c'); leaf(0, 1.8, 0, 1.15, 0.3, 1.1, '#ff7280'); leaf(0, 2.02, 0, 0.7, 0.2, 0.7, '#ff8d97');
    for (const [x, y, z, w] of [[-0.42, 1.5, 0.73, 0.24], [0.3, 1.54, 0.73, 0.18], [0.05, 1.82, 0.56, 0.2], [0.45, 1.72, 0.1, 0.22], [-0.4, 1.72, -0.1, 0.24], [0, 2.14, 0, 0.26]]) l.push([x, y, z, w, y > 2 ? 0.06 : w * 0.8, y > 1.6 && y < 1.8 ? w : 0.05, '#ffffff']);
  } else {
    // 樱花
    l.push([0, 0.6, 0, 0.32, 1.2, 0.32, '#7d5148'], [0.18, 1.1, 0, 0.5, 0.16, 0.18, '#7d5148', { rz: 0.5 }]);
    leaf(0, 1.55, 0, 1.55, 0.6, 1.4, '#ff9ec4'); leaf(0.1, 1.98, -0.05, 1.15, 0.46, 1.05, '#ffb7d4'); leaf(-0.1, 2.32, 0, 0.7, 0.28, 0.65, '#ffd0e4'); leaf(-0.5, 1.35, 0.42, 0.55, 0.36, 0.5, '#ff8bb8'); leaf(0.55, 1.4, 0.35, 0.45, 0.36, 0.5, '#ffaccd');
  }
  return boxes(l);
}
export const cactusGeo = () => boxes([[0, 0.6, 0, 0.36, 1.2, 0.36, '#3fb466'], [0, 0.6, 0, 0.42, 1.1, 0.22, '#52c878'], [0.34, 0.62, 0, 0.3, 0.17, 0.2, '#3fb466'], [0.42, 0.82, 0, 0.18, 0.34, 0.2, '#52c878'], [-0.32, 0.45, 0, 0.26, 0.17, 0.2, '#3fb466'], [-0.38, 0.62, 0, 0.18, 0.3, 0.2, '#52c878'], [0, 1.25, 0, 0.2, 0.12, 0.2, '#ff6fa5'], [0.42, 1.02, 0, 0.12, 0.08, 0.12, '#ff6fa5']]);
export function postGeo(theme) {
  if (theme === 'dojo' || theme === 'meadow') return boxes([[0, 0.1, 0, 0.5, 0.2, 0.5, '#9aa3b8'], [0, 0.6, 0, 0.22, 0.9, 0.22, '#b4bccd'], [0, 1.2, 0, 0.46, 0.36, 0.46, '#ffe28a'], [0, 1.2, 0, 0.5, 0.06, 0.5, '#c8493f'], [0, 1.46, 0, 0.66, 0.14, 0.66, '#c8493f'], [0, 1.6, 0, 0.36, 0.14, 0.36, '#a5382f']]);
  return boxes([[0, 0.8, 0, 0.3, 1.6, 0.3, '#b4bccd']]);
}
export const mushroomGeo = () => boxes([[0, 0.12, 0, 0.36, 0.24, 0.36, '#fff1dc'], [0, 0.3, 0, 0.92, 0.18, 0.92, '#38c6ff'], [0, 0.42, 0, 0.7, 0.1, 0.7, '#6bdcff'], [0.25, 0.4, 0.2, 0.18, 0.04, 0.18, '#ffffff'], [-0.24, 0.48, -0.05, 0.16, 0.03, 0.16, '#ffffff'], [0.05, 0.48, -0.22, 0.14, 0.03, 0.14, '#ffffff'], [-0.15, 0.4, 0.34, 0.14, 0.04, 0.14, '#ffffff']]);
export const rockGeo = (c1, c2) => boxes([[0, 0.16, 0, 0.6, 0.32, 0.5, c1], [0.12, 0.34, -0.04, 0.34, 0.16, 0.32, c2], [-0.3, 0.1, 0.16, 0.26, 0.2, 0.26, c2]]);
export const fencePostGeo = () => boxes([[0, 0.6, 0, 0.2, 1.2, 0.2, '#6b7690'], [0, 1.24, 0, 0.28, 0.12, 0.28, '#ffd23f'], [0, 0.06, 0, 0.32, 0.12, 0.32, '#4f5872'], [0, 0.4, 0, 0.24, 0.08, 0.24, '#ffd23f'], [0, 0.8, 0, 0.24, 0.08, 0.24, '#ffd23f']]);
export const railGeo = (a, b) => boxes([[-0.42, 0.26, 0, 0.14, 0.52, 0.14, b], [0, 0.36, 0, 1, 0.1, 0.08, a], [0, 0.18, 0, 1, 0.1, 0.08, a]]);
