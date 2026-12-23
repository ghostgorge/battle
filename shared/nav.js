import { G } from './maps.js';

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

/** 每张图一份：哪些格子有电网 */
function fenceTiles(W) {
  if (W._ft) return W._ft;
  const s = new Uint8Array(W.w * W.h);
  for (const f of W.fences) {
    if (f.z1 === f.z2) for (let x = f.x1; x < f.x2; x++) s[W.idx(x, f.z1)] = 1;
    else for (let z = f.z1; z < f.z2; z++) s[W.idx(f.x1, z)] = 1;
  }
  return (W._ft = s);
}

/** A*：返回途经格子中心点；走不到返回 null。climb = 能跳上多高。 */
export function findPath(W, sx, sz, tx, tz, { climb = 1.05, ring = 0 } = {}) {
  const w = W.w, h = W.h, n = w * h;
  const start = W.idx(sx, sz), goal = W.idx(tx, tz);
  if (start < 0 || goal < 0 || W.treeAt[goal]) return null;
  if (start === goal) return [{ x: tx, z: tz }];
  const ft = fenceTiles(W);
  const cost = new Float32Array(n).fill(1e9), from = new Int32Array(n).fill(-1), done = new Uint8Array(n);
  const heap = [[0, start]];
  const push = (e) => {
    let i = heap.push(e) - 1;
    while (i > 0) { const q = (i - 1) >> 1; if (heap[q][0] <= heap[i][0]) break; [heap[q], heap[i]] = [heap[i], heap[q]]; i = q; }
  };
  const pop = () => {
    const top = heap[0], last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= heap.length) break;
        if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++;
        if (heap[i][0] <= heap[c][0]) break;
        [heap[c], heap[i]] = [heap[i], heap[c]]; i = c;
      }
    }
    return top;
  };
  cost[start] = 0;
  const gx = goal % w, gz = (goal / w) | 0;
  while (heap.length) {
    const [, c] = pop();
    if (done[c]) continue;
    done[c] = 1;
    if (c === goal) break;
    const cx = c % w, cz = (c / w) | 0, ch = W.height[c];
    for (const [dx, dz] of DIRS) {
      const x = cx + dx, z = cz + dz;
      if (x < 0 || z < 0 || x >= w || z >= h) continue;
      const k = z * w + x;
      if (done[k] || W.treeAt[k]) continue;
      const nh = W.height[k];
      if (nh - ch > climb) continue;
      if (dx && dz) {
        const a = cz * w + x, b = z * w + cx;
        if (W.treeAt[a] || W.treeAt[b] || W.height[a] > ch || W.height[b] > ch || nh > ch) continue;
      }
      let step = dx && dz ? 1.42 : 1;
      if (nh > ch) step += 1.6;
      const gr = W.ground[k];
      if (nh === 0) { if (gr === G.water) step += 0.8; else if (gr === G.quick) step += 2; else if (gr === G.bounce) step += 3; }
      if (ft[k]) step += 5;
      if (ring && Math.hypot(x + 0.5 - w / 2, z + 0.5 - h / 2) > ring) step += 4;
      for (const [ax, az] of DIRS.slice(0, 4)) { const q = W.idx(x + ax, z + az); if (q >= 0 && W.treeAt[q] === 3) step += 1.5; }
      const g = cost[c] + step;
      if (g < cost[k]) {
        cost[k] = g; from[k] = c;
        push([g + Math.hypot(gx - x, gz - z), k]);
      }
    }
  }
  if (from[goal] < 0) return null;
  const out = [];
  for (let c = goal; c !== start; c = from[c]) out.push({ x: (c % w) + 0.5, z: ((c / w) | 0) + 0.5 });
  out.reverse();
  out[out.length - 1] = { x: tx, z: tz };
  return out;
}

/** 能不能从 a 直走到 b（同一高度、没有树和危险地面） */
export function walkLine(W, ax, az, bx, bz, y) {
  const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 0.25);
  const px = d ? (-(bz - az) / d) * 0.33 : 0, pz = d ? ((bx - ax) / d) * 0.33 : 0;
  const ft = fenceTiles(W);
  for (let i = 1; i <= n; i++) {
    const x = ax + ((bx - ax) * i) / n, z = az + ((bz - az) * i) / n;
    for (const s of [-1, 0, 1]) {
      const k = W.idx(x + px * s, z + pz * s);
      if (k < 0 || Math.abs(W.height[k] - y) > 0.25 || W.treeAt[k] || ft[k] || W.ground[k] === G.quick || W.ground[k] === G.bounce) return false;
    }
  }
  return true;
}
