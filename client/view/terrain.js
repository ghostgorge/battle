import * as THREE from '../../vendor/three.module.min.js';
import { B, G } from '../../shared/maps.js';
import { boxes, treeGeo, cactusGeo, postGeo, mushroomGeo, rockGeo, fencePostGeo, railGeo } from './models.js';

export const THEMES = {
  meadow: { sky: '#8fdcff', base: ['#8ddc5a', '#9fe76c', '#78cb4b'], alt: ['#ecd097', '#f6deab', '#d9b878'], edge: '#5fae3c', water: ['#46b8f5', '#6fd0ff', '#d9f6ff'], grass: ['#2f9e3f', '#4dc04d', '#a6ec6a'], rail: ['#f3e2bd', '#d2b27e'], sun: '#fff3d6', hemi: ['#e4f6ff', '#a8d98a'], air: '#fff7a8', rock: ['#a9b2c4', '#c3cbda'] },
  desert: { sky: '#ffe3b0', base: ['#ffdc92', '#ffe6a8', '#f6cb78'], alt: ['#f0c07c', '#f7cd8f', '#dfa962'], edge: '#d9a558', water: ['#46b8f5', '#6fd0ff', '#d9f6ff'], grass: ['#c7922f', '#e4b843', '#fff0a0'], rail: ['#e9b978', '#b9834a'], sun: '#fff0cf', hemi: ['#fff6e2', '#f0c98a'], air: '#fff1c2', rock: ['#d59a62', '#e8b57f'] },
  snow: { sky: '#cfeeff', base: ['#eef7ff', '#ffffff', '#dcebf8'], alt: ['#d3e6f5', '#e2f0fa', '#bfd8ec'], edge: '#b3cfe4', water: ['#46b8f5', '#6fd0ff', '#d9f6ff'], grass: ['#3a9fae', '#6cc9cf', '#f2ffff'], rail: ['#c69a74', '#94694a'], sun: '#fff6ea', hemi: ['#f0f9ff', '#c4d8ee'], air: '#ffffff', rock: ['#9fb4cc', '#ffffff'] },
  forest: { sky: '#a8e6cf', base: ['#6cc972', '#7bd77f', '#58b463'], alt: ['#c99a6b', '#d8ab7c', '#b18355'], edge: '#3f9650', water: ['#36a9d8', '#5cc6ea', '#d2f5ff'], grass: ['#1f8a5a', '#35ac6b', '#a2ef8d'], rail: ['#c79a6b', '#8f6844'], sun: '#fff5d0', hemi: ['#e2fff0', '#7cc08a'], air: '#e9ff9a', rock: ['#8fa39a', '#7fcf86'] },
  dojo: { sky: '#ffd9e8', base: ['#a9de72', '#b9e985', '#95cd5f'], alt: ['#e8b377', '#f1c189', '#d59f63'], edge: '#7bb548', water: ['#46b8f5', '#6fd0ff', '#d9f6ff'], grass: ['#3c9c4c', '#5dbd57', '#ffc0dc'], rail: ['#d2574c', '#a33f39'], sun: '#fff1e4', hemi: ['#fff0f6', '#c6dba0'], air: '#ffb3d1', rock: ['#a4abbb', '#c0c7d4'] },
};

const hash = (x, y) => {
  let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
const smooth = (t) => t * t * (3 - 2 * t);
const vnoise = (x, y) => {
  const i = Math.floor(x), j = Math.floor(y), u = smooth(x - i), v = smooth(y - j);
  const a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
};
const rgb = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const shade = (h, f) => { const c = rgb(h); return '#' + c.map((v) => Math.max(0, Math.min(255, Math.round(v * f))).toString(16).padStart(2, '0')).join(''); };

function pixelTexture(w, h, draw, repeat) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const x = c.getContext('2d');
  draw(x, (i, j, col, ww = 1, hh = 1) => { x.fillStyle = col; x.fillRect(i, j, ww, hh); });
  const t = new THREE.CanvasTexture(c);
  t.magFilter = t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

const PPT = 16, M = 11; // 每格像素；地图外的装饰边距
const LETTER = { A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'], B: ['####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.'] };

/** 把整张地面画成一张大像素图：边缘抖动、碎草、花、石子 */
function paintGround(W, T, id) {
  const w = (W.w + M * 2) * PPT, h = (W.h + M * 2) * PPT;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const x = c.getContext('2d'), img = x.createImageData(w, h), D = img.data;
  const pal = {
    [G.base]: T.base.map(rgb), [G.alt]: T.alt.map(rgb), [G.bounce]: T.base.map(rgb),
    [G.ice]: ['#a9e6f8', '#c9f3fe', '#8fd6ee'].map(rgb), [G.quick]: ['#dca45c', '#e8b570', '#c98d45'].map(rgb),
  };
  const edge = rgb(T.edge), wood = id === 'dojo';
  const at = (u, v) => W.G(u, v);
  const type = (px, py) => {
    const u = (px + 0.5) / PPT - M, v = (py + 0.5) / PPT - M;
    const g0 = at(u, v);
    if (wood && g0 === G.alt) return g0;
    const jx = (vnoise(px / 5, py / 5) - 0.5) * 0.7, jz = (vnoise(px / 5 + 50, py / 5) - 0.5) * 0.7;
    const g = at(u + jx, v + jz);
    return g === G.bounce || (wood && g === G.alt) ? G.base : g;
  };
  const row = new Uint8Array(w * h);
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) row[j * w + i] = type(i, j);
  for (let j = 0; j < h; j++)
    for (let i = 0; i < w; i++) {
      const g = row[j * w + i], o = (j * w + i) * 4;
      if (g === G.water) { D[o + 3] = 0; continue; }
      const n = hash(i, j), m = vnoise(i / 13, j / 13) * 0.7 + vnoise(i / 4, j / 4) * 0.3;
      let q = pal[g][m > 0.6 ? 1 : m < 0.38 ? 2 : 0], f = 1;
      if (g === G.alt && wood) {
        // 木地板：横条，错缝
        const u = i % 32, v = j % 8, r = Math.floor(j / 8), off = (r * 13) % 32;
        q = pal[g][hash(r, Math.floor((i + off) / 32)) > 0.6 ? 1 : hash(r + 9, Math.floor((i + off) / 32)) > 0.6 ? 2 : 0];
        if (v === 7) f = 0.84; else if (v === 0) f = 1.05;
        if ((u + off) % 32 === 0) f = 0.8;
        if (n > 0.985) f *= 0.93;
      } else if (g === G.ice) {
        const s = (i + j * 2) % 37;
        if (s < 2 && vnoise(i / 9, j / 9) > 0.55) q = [255, 255, 255];
        if (n > 0.996) q = [255, 255, 255];
      } else if (g === G.quick) {
        const u = (i / PPT) * 6.3, v = (j / PPT) * 6.3;
        f = 1 + Math.sign(Math.sin(u * 0.8 + Math.sin(v * 0.9) * 1.6 + v)) * 0.045;
      } else if (n > 0.975) f = 1.07; else if (n < 0.025) f = 0.92;
      // 交界描边
      const up = j ? row[(j - 1) * w + i] : g, dn = j < h - 1 ? row[(j + 1) * w + i] : g, lf = i ? row[j * w + i - 1] : g, rt = i < w - 1 ? row[j * w + i + 1] : g;
      if (up !== g || dn !== g || lf !== g || rt !== g) {
        if (up === G.water || dn === G.water || lf === G.water || rt === G.water) q = [255, 246, 214];
        else if (g === G.base) q = edge;
        else f *= 0.93;
      }
      D[o] = Math.min(255, q[0] * f); D[o + 1] = Math.min(255, q[1] * f); D[o + 2] = Math.min(255, q[2] * f); D[o + 3] = 255;
    }
  x.putImageData(img, 0, 0);
  const dot = (i, j, col, a = 1, b = 1) => { x.fillStyle = col; x.fillRect(i, j, a, b); };
  const isBase = (i, j) => i > 2 && j > 2 && i < w - 6 && j < h - 6 && row[j * w + i] === G.base && row[(j + 3) * w + i + 3] === G.base;
  for (let k = 0; k < (w * h) / 260; k++) {
    const i = Math.floor(hash(k, 1) * w), j = Math.floor(hash(k, 2) * h), r = hash(k, 3);
    if (!isBase(i, j)) continue;
    if (id === 'snow') { if (r < 0.3) { dot(i, j, T.base[2], 4); dot(i + 1, j + 1, T.base[2], 4); } else if (r < 0.42) dot(i, j, '#ffffff', 2, 2); continue; }
    if (id === 'desert') { if (r < 0.45) { dot(i, j, T.base[2], 5); dot(i + 3, j + 1, T.base[2], 5); } else if (r < 0.52) { dot(i, j, '#d9a766', 3, 2); dot(i, j, '#f0c48a', 2); } continue; }
    if (r < 0.55) { const c1 = shade(T.base[2], 0.93); dot(i, j + 1, c1, 1, 2); dot(i + 1, j + 2, c1); dot(i + 2, j, c1, 1, 2); dot(i + 3, j + 1, T.base[1], 1, 2); }
    else if (r < 0.64) {
      const f = id === 'dojo' ? ['#ffb7d4', '#ffd0e4'] : id === 'forest' ? ['#fff3a0', '#c9a2ff'] : ['#ffffff', '#ffe14d', '#ff9ec9'];
      const c1 = f[Math.floor(hash(k, 5) * f.length)];
      dot(i + 1, j, c1); dot(i, j + 1, c1, 3); dot(i + 1, j + 2, c1); dot(i + 1, j + 1, id === 'dojo' ? '#ff8bb8' : '#ffb02e');
    }
  }
  // 道场中央的圆形纹样
  if (id === 'dojo') {
    const cx = w / 2, cy = h / 2;
    for (let a = 0; a < 900; a++) { const t = (a / 900) * 6.2832; for (const R of [66, 67, 68, 74]) dot(Math.floor(cx + Math.cos(t) * R), Math.floor(cy + Math.sin(t) * R), '#c8493f'); }
  }
  W.sites.forEach((s, n) => {
    const cx = (s.x + M) * PPT, cy = (s.z + M) * PPT, c1 = n ? '#2f9bff' : '#ff7a2e';
    x.fillStyle = 'rgba(255,255,255,.35)';
    for (let j = -36; j <= 36; j++) for (let i = -36; i <= 36; i++) { const d = Math.hypot(i, j); if (d < 34) x.fillRect(cx + i, cy + j, 1, 1); }
    for (let a = 0; a < 700; a++) { const t = (a / 700) * 6.2832; if (Math.floor(t * 4) % 2) for (const R of [33, 34, 35]) dot(Math.floor(cx + Math.cos(t) * R), Math.floor(cy + Math.sin(t) * R), c1); }
    LETTER['AB'[n]].forEach((r, j) => [...r].forEach((ch, i) => ch === '#' && dot(cx - 12 + i * 5, cy - 17 + j * 5, c1, 5, 5)));
  });
  const t = new THREE.CanvasTexture(c);
  t.magFilter = t.minFilter = THREE.NearestFilter;
  t.generateMipmaps = false;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// ───────────── 砖块贴图 ─────────────
function brickSide(P, a, b, mortar, bw = 8, bh = 5) {
  P(0, 0, mortar, 16, 16);
  for (let r = 0, y = 0; y < 16; r++, y += bh + 0) {
    const off = r % 2 ? -bw / 2 : 0;
    for (let x = off; x < 16; x += bw) {
      const c = hash(r, x + 99) > 0.5 ? a : b;
      P(Math.max(0, x), y, c, Math.min(bw - 1, 16 - x), Math.min(bh - 1, 16 - y));
      P(Math.max(0, x), y, shade(c, 1.12), Math.min(bw - 1, 16 - x), 1);
    }
  }
}
function speck(P, base, amt = 26, s = 1) {
  P(0, 0, base, 16, 16);
  for (let k = 0; k < amt; k++) P(Math.floor(hash(k, 7 + s) * 16), Math.floor(hash(k, 8 + s) * 16), shade(base, hash(k, 9) > 0.5 ? 1.07 : 0.92), 1 + (hash(k, 4) > 0.6), 1);
}
function crateTex() {
  return pixelTexture(16, 16, (x, P) => {
    P(0, 0, '#d99a55', 16, 16);
    for (let j = 0; j < 16; j += 4) P(0, j, '#c08243', 16, 1);
    for (let i = 2; i < 14; i++) { P(i, i, '#a8692f', 2, 1); P(15 - i, i, '#a8692f', 2, 1); }
    P(0, 0, '#a8692f', 16, 2); P(0, 14, '#a8692f', 16, 2); P(0, 0, '#a8692f', 2, 16); P(14, 0, '#a8692f', 2, 16);
    P(0, 0, '#edb876', 16, 1); P(0, 0, '#edb876', 1, 16);
    for (const [i, j] of [[1, 1], [14, 1], [1, 14], [14, 14]]) P(i, j, '#ffe3a8');
  });
}
function blockLook(id, T) {
  const tex = (f) => pixelTexture(16, 16, f, true);
  const L = {
    meadow: { hard: ['#aab4c8', '#98a3ba', '#7a859e'], brick: ['#ff8a6b', '#f2775a', '#ffe2c4'], top: ['#c4cddd', '#ffb79c'] },
    desert: { hard: ['#e8b57f', '#dba56d', '#b9834a'], brick: ['#f0a468', '#e5955a', '#ffe0b0'], top: ['#f6cd9b', '#ffc894'] },
    snow: { hard: ['#a9c8ea', '#97b9e0', '#7597c4'], brick: ['#d8ecfb', '#c6e1f6', '#9cc2e2'], top: ['#ffffff', '#ffffff'] },
    forest: { hard: ['#93a79b', '#82988b', '#63796c'], brick: ['#c98e63', '#bb7f55', '#8a5a3a'], top: ['#8fd68b', '#dba67c'] },
    dojo: { hard: ['#f7f0e2', '#efe6d4', '#8a5a44'], brick: ['#ff9d7c', '#f38b69', '#ffe8d2'], top: ['#6d5f7a', '#ffc3a8'] },
  }[id];
  const capped = (cap, side, n = 4) => tex((x, P) => {
    side(P);
    for (let i = 0; i < 16; i++) { const d = n + (hash(i, 3) > 0.5 ? 1 : 0) + (hash(i, 5) > 0.75 ? 1 : 0); P(i, 0, cap, 1, d); P(i, d, shade(cap, 0.78)); }
    P(0, 0, shade(cap, 1.06), 16, 1);
  });
  const soil = id === 'desert' ? ['#e9b06a', '#d99b55'] : id === 'snow' ? ['#a9d3ee', '#94c3e3'] : id === 'dojo' ? ['#b9794a', '#a5683d'] : ['#c08a5a', '#ac784b'];
  return {
    [B.hard]: { side: tex((x, P) => (id === 'dojo' ? (P(0, 0, L.hard[0], 16, 16), P(0, 0, L.hard[2], 16, 2), P(0, 14, L.hard[2], 16, 2), P(0, 0, L.hard[2], 1, 16), P(7, 0, L.hard[2], 2, 16), P(15, 0, L.hard[2], 1, 16)) : brickSide(P, L.hard[0], L.hard[1], L.hard[2], 8, 8))), top: tex((x, P) => speck(P, L.top[0])) },
    [B.brick]: { side: tex((x, P) => brickSide(P, L.brick[0], L.brick[1], L.brick[2])), top: tex((x, P) => { speck(P, L.top[1]); P(0, 0, shade(L.top[1], 0.9), 16, 1); P(0, 0, shade(L.top[1], 0.9), 1, 16); }) },
    [B.crate]: { side: crateTex(), top: crateTex() },
    [B.plateau]: {
      side: capped(id === 'dojo' ? '#e8b377' : T.base[0], (P) => { P(0, 0, soil[0], 16, 16); for (let k = 0; k < 14; k++) P(Math.floor(hash(k, 1) * 14), 5 + Math.floor(hash(k, 2) * 11), k % 3 ? soil[1] : shade(soil[0], 1.12), 3, 1); P(0, 15, shade(soil[1], 0.85), 16, 1); }),
      top: tex((x, P) => { if (id === 'dojo') { P(0, 0, T.alt[0], 16, 16); for (let j = 0; j < 16; j += 8) { P(0, j, T.alt[1], 16, 1); P(0, j + 7, T.alt[2], 16, 1); } } else { speck(P, T.base[1], 34); P(0, 0, shade(T.base[1], 1.12), 16, 1); P(0, 15, shade(T.base[1], 0.93), 16, 1); } }),
    },
  };
}

function grassTex(cols, stub) {
  return pixelTexture(32, 22, (x, P) => {
    for (let i = 0; i < 32; i++) {
      if (stub && hash(i, 31) < 0.4) continue;
      const r = hash(i, 11), top = stub ? 14 + Math.floor(r * 7) : Math.floor(r * 9) + (i % 3 === 0 ? 0 : 3);
      for (let j = top; j < 22; j++) {
        const f = (j - top) / (22 - top);
        const c = f < 0.18 ? cols[2] : f < 0.55 ? cols[1] : cols[0];
        P(i, j, i % 4 === 3 && f > 0.25 ? cols[0] : c);
      }
    }
  });
}

/** 一条电网：两根柱子 + 电线 + 几帧闪电 */
export class FenceView {
  constructor(f, mats, color) {
    this.g = new THREE.Group();
    const dx = f.x2 - f.x1, dz = f.z2 - f.z1, len = Math.hypot(dx, dz);
    this.g.position.set(f.x1, 0, f.z1);
    this.g.rotation.y = -Math.atan2(dz, dx);
    const post = mats.postGeo;
    for (const x of [0, len]) { const m = new THREE.Mesh(post, mats.vox); m.position.x = x; m.castShadow = true; this.g.add(m); }
    const wire = boxes([0.32, 0.62, 0.92].map((y) => [len / 2, y, 0, len, 0.045, 0.045, '#ffffff']));
    this.wire = new THREE.Mesh(wire, new THREE.MeshBasicMaterial({ vertexColors: true }));
    this.g.add(this.wire);
    this.on = new THREE.Color(color || '#ffe14d'); this.off = new THREE.Color('#8f9ab0');
    this.bolts = [];
    for (let n = 0; n < 4; n++) {
      const l = [], seg = Math.ceil(len * 4);
      for (const y0 of [0.4, 0.8]) {
        let y = y0, z = 0;
        for (let i = 0; i < seg; i++) {
          const ny = i === seg - 1 ? y0 : y0 + (Math.random() - 0.5) * 0.46, nz = (Math.random() - 0.5) * 0.26, u = len / seg;
          l.push([(i + 0.5) * u, (y + ny) / 2, (z + nz) / 2, u + 0.03, 0.05 + Math.random() * 0.03, 0.05, Math.random() < 0.5 ? '#ffffff' : color || '#ffe95c', { rz: Math.atan2(ny - y, u) }]);
          y = ny; z = nz;
        }
      }
      const m = new THREE.Mesh(boxes(l), mats.glow);
      m.visible = false;
      this.g.add(m);
      this.bolts.push(m);
    }
  }
  update(state, time) {
    const k = Math.floor(time * 16);
    this.bolts.forEach((b, i) => { b.visible = (state === 2 && k % 4 === i) || (state === 1 && k % 8 === i); });
    this.wire.material.color.copy(state === 2 || (state === 1 && k % 4 < 2) ? this.on : this.off);
  }
  dispose() { this.g.removeFromParent(); }
}

export class Terrain {
  constructor(scene, W) {
    this.W = W;
    const id = W.def.theme, T = (this.T = THEMES[id]);
    this.id = id;
    const g = (this.group = new THREE.Group());
    scene.add(g);
    this.time = { value: 0 };
    this.push = { value: Array.from({ length: 12 }, () => new THREE.Vector4(0, 0, 0, 0)) };
    this.mats = {
      vox: new THREE.MeshLambertMaterial({ vertexColors: true }),
      glow: new THREE.MeshBasicMaterial({ vertexColors: true }),
      postGeo: fencePostGeo(),
    };
    const add = (m, cast = true, recv = true) => { m.castShadow = cast; m.receiveShadow = recv; g.add(m); return m; };

    // 地面与水
    const gw = W.w + M * 2, gh = W.h + M * 2;
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(gw, gh).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ map: paintGround(W, T, id), alphaTest: 0.5 }));
    ground.position.set(W.w / 2, 0, W.h / 2);
    add(ground, false);
    if (W.ground.includes(G.water)) {
      const c = T.water.map((h) => new THREE.Color(h));
      const water = new THREE.Mesh(new THREE.PlaneGeometry(W.w, W.h).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
        uniforms: { t: this.time, a: { value: c[0] }, b: { value: c[1] }, f: { value: c[2] } },
        vertexShader: 'varying vec2 p;void main(){vec4 w=modelMatrix*vec4(position,1.);p=w.xz;gl_Position=projectionMatrix*viewMatrix*w;}',
        fragmentShader: `uniform float t;uniform vec3 a,b,f;varying vec2 p;
          void main(){vec2 q=floor(p*16.)/16.;float s=floor(t*6.)/6.;
          float w=sin(q.x*3.1+s*1.1+sin(q.y*4.+s)*1.3)+sin(q.y*5.3-s*.9+sin(q.x*2.3-s*.7)*1.5);
          vec3 c=w>1.55?f:w>.35?b:a;gl_FragColor=vec4(c,1.);}`,
      }));
      water.position.set(W.w / 2, -0.12, W.h / 2);
      add(water, false, false);
    }

    // 砖块：同类型同高度合并实例
    const look = blockLook(id, T);
    this.blockSlot = new Map();
    const groups = {};
    for (let i = 0; i < W.block.length; i++) if (W.init.block[i]) (groups[W.init.block[i] + ',' + W.init.height[i]] ??= []).push(i);
    const mtx = new THREE.Matrix4();
    for (const key in groups) {
      const [b, h] = key.split(',').map(Number), list = groups[key];
      const s = b === B.crate ? 0.94 : 1;
      const geo = new THREE.BoxGeometry(s, h * s, s).translate(0, (h * s) / 2, 0);
      const uv = geo.attributes.uv;
      for (let k = 0; k < uv.count; k++) if (k < 8 || k > 15) uv.setY(k, uv.getY(k) * h);
      const side = new THREE.MeshLambertMaterial({ map: look[b].side }), top = new THREE.MeshLambertMaterial({ map: look[b].top });
      const m = add(new THREE.InstancedMesh(geo, [side, side, top, top, side, side], list.length));
      m.frustumCulled = false;
      list.forEach((i, n) => {
        this.blockSlot.set(i, { m, n });
        m.setMatrixAt(n, mtx.makeTranslation((i % W.w) + 0.5, 0, Math.floor(i / W.w) + 0.5));
        const v = 0.95 + hash(i, 4) * 0.08;
        m.setColorAt(n, new THREE.Color(v, v, v));
      });
    }

    // 高草
    const gi = [];
    for (let i = 0; i < W.grass.length; i++) if (W.init.grass[i]) gi.push(i);
    this.grassSlot = new Map();
    this.grassGrow = new Map();
    if (gi.length) {
      const mk = (stub) => {
        const h = stub ? 0.8 : 0.98, pg = [];
        for (const [z, dx] of [[-0.34, 0], [0.0, 0.07], [0.34, -0.05]]) pg.push(new THREE.PlaneGeometry(1.12, h).translate(dx, h / 2, z));
        const pos = [], uv = [], nor = [], idx = [];
        pg.forEach((q, n) => {
          for (let k = 0; k < 4; k++) { pos.push(q.attributes.position.getX(k), q.attributes.position.getY(k), q.attributes.position.getZ(k)); uv.push(q.attributes.uv.getX(k), q.attributes.uv.getY(k)); nor.push(0, 1, 0); }
          idx.push(...[0, 2, 1, 2, 3, 1].map((v) => v + n * 4));
        });
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
        geo.setIndex(idx);
        const mat = new THREE.MeshLambertMaterial({ map: grassTex(T.grass, stub), alphaTest: 0.5 });
        if (!stub) this.windy(mat, 1);
        const m = add(new THREE.InstancedMesh(geo, mat, gi.length), false);
        m.frustumCulled = false;
        return m;
      };
      this.tall = mk(false); this.stub = mk(true);
      gi.forEach((i, n) => {
        this.grassSlot.set(i, n);
        const v = 0.92 + hash(i, 6) * 0.14;
        this.tall.setColorAt(n, new THREE.Color(v, v, v));
        this.setGrass(i, W.grass[i] === 1 ? 1 : 0);
      });
    }

    // 树、灯笼、仙人掌、蘑菇
    const leafMat = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.windy(leafMat, 0.12);
    const inst = (geo, mat, list) => {
      if (!list.length) return;
      const m = add(new THREE.InstancedMesh(geo, mat, list.length));
      m.frustumCulled = false;
      const q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
      list.forEach((o, n) => m.setMatrixAt(n, mtx.compose(new THREE.Vector3(o.x, o.y || 0, o.z), q.setFromAxisAngle(up, o.r || 0), new THREE.Vector3(1, 1, 1).multiplyScalar(o.s || 1))));
    };
    const trees = W.trees.filter((t) => t.kind === 1).map((t, i) => ({ x: t.x, z: t.z, s: 0.92 + hash(i, 2) * 0.2, r: id === 'desert' ? hash(i, 3) * 6 : Math.floor(hash(i, 3) * 4) * 0.12 }));
    const rocks = [], rails = [];
    for (let k = 0; k < 170; k++) {
      const x = -M + hash(k, 21) * gw, z = -M + hash(k, 22) * gh;
      const out = Math.max(-x, x - W.w, -z, z - W.h);
      if (out < 1.3) continue;
      if (z > W.h && z < W.h + 5 && hash(k, 23) > 0.0) { if (hash(k, 24) < 0.4) rocks.push({ x, z, r: hash(k, 3) * 6, s: 0.7 + hash(k, 5) }); continue; }
      if (hash(k, 24) < 0.72) trees.push({ x, z, s: 0.9 + hash(k, 5) * 0.4, r: hash(k, 6) * 0.4 }); else rocks.push({ x, z, r: hash(k, 3) * 6, s: 0.8 + hash(k, 5) });
    }
    for (let i = 0; i < W.w; i++) rails.push({ x: i + 0.5, z: -0.12 }, { x: i + 0.5, z: W.h + 0.12 });
    for (let j = 0; j < W.h; j++) rails.push({ x: -0.12, z: j + 0.5, r: Math.PI / 2 }, { x: W.w + 0.12, z: j + 0.5, r: Math.PI / 2 });
    inst(treeGeo(id), leafMat, trees);
    inst(rockGeo(...T.rock), this.mats.vox, rocks);
    inst(railGeo(...T.rail), this.mats.vox, rails);
    inst(cactusGeo(), this.mats.vox, W.trees.filter((t) => t.kind === 3).map((t, i) => ({ ...t, r: hash(i, 1) * 0.6 - 0.3 })));
    inst(postGeo(id), this.mats.vox, W.trees.filter((t) => t.kind === 2).map((t) => ({ ...t, r: 0 })));
    const mush = [];
    for (let i = 0; i < W.ground.length; i++) if (W.ground[i] === G.bounce) mush.push(i);
    this.mush = mush.map((i) => {
      const m = add(new THREE.Mesh(mushroomGeo(), this.mats.vox));
      m.position.set((i % W.w) + 0.5, 0, Math.floor(i / W.w) + 0.5);
      m.userData.i = i; m.userData.t = -9;
      return m;
    });

    this.fences = W.fences.map((f) => { const v = new FenceView(f, this.mats); g.add(v.g); v.f = f; return v; });
    this.nets = new Map();
  }

  /** 给材质加上随风摆动和被人拨开的效果 */
  windy(mat, amt) {
    mat.onBeforeCompile = (s) => {
      s.uniforms.uT = this.time; s.uniforms.uPush = this.push;
      s.vertexShader = 'uniform float uT;uniform vec4 uPush[12];\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
        vec3 wp=(modelMatrix*instanceMatrix*vec4(position,1.)).xyz; float hh=max(0.,position.y);
        transformed.x+=(sin(uT*2.1+wp.x*1.2+wp.z*.7)*.075+sin(uT*3.7+wp.z*2.)*.03)*hh*${amt.toFixed(2)};
        ${amt >= 1 ? 'for(int i=0;i<12;i++){vec2 d=wp.xz-uPush[i].xy;float l=length(d);float k=max(0.,1.-l/.85)*uPush[i].z*hh;transformed.x+=(l>.01?d.x/l:0.)*k*.55;transformed.y-=k*.28;}' : ''}`);
    };
    mat.customProgramCacheKey = () => 'windy' + amt;
  }
  setGrass(i, s) {
    const n = this.grassSlot.get(i);
    if (n === undefined) return;
    const W = this.W, m = new THREE.Matrix4(), x = (i % W.w) + 0.5, z = Math.floor(i / W.w) + 0.5;
    const flip = hash(i, 8) > 0.5 ? 1 : 0.94;
    this.tall.setMatrixAt(n, m.makeScale(flip, s, 1).setPosition(x, s ? 0 : -5, z));
    this.stub.setMatrixAt(n, m.makeScale(1, 1, 1).setPosition(x, s < 1 ? 0 : -5, z));
    this.tall.instanceMatrix.needsUpdate = this.stub.instanceMatrix.needsUpdate = true;
  }
  /** 地形变化：砖被炸掉、草被砍掉或长回来 */
  tile([i, b, , g]) {
    const s = this.blockSlot.get(i);
    if (s) {
      const W = this.W, m = new THREE.Matrix4();
      m.makeTranslation((i % W.w) + 0.5, b ? 0 : -9, Math.floor(i / W.w) + 0.5);
      s.m.setMatrixAt(s.n, m);
      s.m.instanceMatrix.needsUpdate = true;
    }
    if (this.grassSlot.has(i)) { if (g === 1) this.grassGrow.set(i, 0); else { this.grassGrow.delete(i); this.setGrass(i, 0); } }
  }
  resetTiles() {
    for (const [i] of this.blockSlot) this.tile([i, this.W.init.block[i], 0, 0]);
    this.grassGrow.clear();
    for (const [i] of this.grassSlot) this.setGrass(i, 1);
  }
  bounceAt(x, z, t) { for (const m of this.mush) if (Math.hypot(m.position.x - x, m.position.z - z) < 1) m.userData.t = t; }
  update(dt, time, simT, nets) {
    this.time.value = time;
    for (const [i, s] of this.grassGrow) { const n = Math.min(1, s + dt * 2.5); this.setGrass(i, n); if (n >= 1) this.grassGrow.delete(i); else this.grassGrow.set(i, n); }
    for (const m of this.mush) { const e = time - m.userData.t; const k = e < 0.6 ? Math.exp(-e * 6) * Math.cos(e * 26) * 0.5 : 0; m.scale.set(1 + k * 0.4, 1 - k, 1 + k * 0.4); }
    for (const v of this.fences) v.update(this.W.fenceState(v.f, simT), time);
    const live = new Set();
    for (const n of nets || []) {
      live.add(n.id);
      let v = this.nets.get(n.id);
      if (!v) { v = new FenceView(n, this.mats, n.tm === 1 ? '#ff9a8a' : '#8fe0ff'); this.group.add(v.g); this.nets.set(n.id, v); v.t = time; }
      const k = Math.min(1, (time - v.t) * 5);
      v.g.scale.set(1, n.u < 0.3 ? n.u / 0.3 : k, 1);
      v.update(2, time);
    }
    for (const [id, v] of this.nets) if (!live.has(id)) { v.dispose(); this.nets.delete(id); }
  }
  dispose() {
    this.group.traverse((o) => { o.geometry?.dispose(); for (const m of [].concat(o.material || [])) { m.map?.dispose(); m.dispose(); } });
    this.group.removeFromParent();
  }
}
