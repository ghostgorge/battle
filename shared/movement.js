import { PHYS, CROWN } from './constants.js';
import { G } from './maps.js';

export const has = (p, k, now) => (p.fx[k] || 0) > now;

/** 这一刻能不能自己动 */
export const canAct = (p, now) => p.alive && !p.down && !has(p, 'freeze', now) && !has(p, 'stun', now);

export function moveSpeed(p, world, now) {
  let s = PHYS.speed * (p.slow || 1);
  if (has(p, 'crown', now)) s *= CROWN.speed;
  if (has(p, 'speed', now)) s *= 1.42;
  if (has(p, 'mallet', now)) s *= 0.62;
  if (has(p, 'chick', now)) s *= 1.12;
  if (p.down) s = 1;
  if (p.charge > 0) s *= 0.6;
  if (p.busy) s *= 0.15;
  if (p.y < 0.3) {
    const g = world.G(p.x, p.z);
    if (g === G.water) s *= 0.62;
    if (g === G.quick) s *= 0.45;
  }
  return s;
}

/**
 * 玩家移动的唯一实现。服务器权威计算和客户端预测都调用它，
 * 所以它只能读 p、输入、地形和时间，不能碰别的状态。
 */
export function stepMove(p, inp, dt, world, now, ev) {
  if (!p.alive) return;
  const act = canAct(p, now) || p.down;
  let mx = act && !p.locked ? inp.mx : 0;
  let mz = act && !p.locked ? inp.mz : 0;
  const l = Math.hypot(mx, mz);
  if (l > 1) { mx /= l; mz /= l; }
  if (has(p, 'crown', now)) { mx = -mx; mz = -mz; } // 颠倒王冠：方向全反

  const wings = has(p, 'wings', now);
  const spd = moveSpeed(p, world, now) * (wings && !p.ground ? 1.18 : 1);
  const surf = p.ground && p.y < 0.3 ? world.G(p.x, p.z) : -1;
  let acc = p.ground ? (surf === G.ice ? PHYS.accelIce : PHYS.accelGround) : PHYS.accelAir;
  if (!act) acc = has(p, 'freeze', now) ? 40 : surf === G.ice ? 3 : 12; // 硬直时保留击退惯性
  const dx = mx * spd - p.vx, dz = mz * spd - p.vz;
  const dl = Math.hypot(dx, dz), step = acc * dt;
  if (dl <= step) { p.vx = mx * spd; p.vz = mz * spd; }
  else { p.vx += (dx / dl) * step; p.vz += (dz / dl) * step; }

  // 跳跃：提前按有缓冲，离开平台有宽限，长按跳得更高
  const jump = act && !p.down && !p.locked && inp.jump;
  if (jump && !p.jumpHeld) p.jbuf = PHYS.jumpBuffer;
  p.jumpHeld = !!jump;
  p.jbuf = Math.max(0, p.jbuf - dt);
  p.coy = p.ground ? PHYS.coyote : Math.max(0, p.coy - dt);
  if (p.jbuf > 0 && p.coy > 0) {
    p.vy = wings ? PHYS.jumpWings : PHYS.jump;
    p.jbuf = 0; p.coy = 0; p.ground = false; p.rising = true;
    ev?.('jump', p);
  }
  if (p.rising && !p.jumpHeld && p.vy > 3) p.vy = Math.max(3, p.vy - 60 * dt);
  if (p.vy <= 0) p.rising = false;
  p.vy -= PHYS.gravity * dt;
  if (wings && p.jumpHeld && p.vy < -PHYS.glideFall) p.vy = -PHYS.glideFall;
  if (p.vy < -22) p.vy = -22;

  // 分轴碰撞
  const r = PHYS.radius - 0.04, clearY = p.y + PHYS.stepUp;
  const nx = p.x + p.vx * dt;
  if (!world.blocked(nx, p.z, r, clearY)) p.x = nx; else p.vx = 0;
  const nz = p.z + p.vz * dt;
  if (!world.blocked(p.x, nz, r, clearY)) p.z = nz; else p.vz = 0;

  // 树干、灯笼、仙人掌：圆柱推出
  const ci = Math.floor(p.x), cj = Math.floor(p.z);
  for (let j = cj - 1; j <= cj + 1; j++)
    for (let i = ci - 1; i <= ci + 1; i++) {
      const k = world.idx(i, j);
      if (k < 0 || !world.treeAt[k]) continue;
      const kind = world.treeAt[k], tr = kind === 1 ? 0.34 : kind === 2 ? 0.26 : 0.32;
      const th = kind === 1 ? 4 : kind === 2 ? 2.2 : 1.2;
      if (p.y >= th) continue;
      const ox = p.x - i - 0.5, oz = p.z - j - 0.5, d = Math.hypot(ox, oz) || 0.001, m = tr + PHYS.radius;
      if (d < m) {
        const tx = i + 0.5 + (ox / d) * m, tz = j + 0.5 + (oz / d) * m;
        if (!world.blocked(tx, tz, r, clearY)) { p.x = tx; p.z = tz; }
      }
    }

  const wasAir = !p.ground;
  p.y += p.vy * dt;
  const floor = world.support(p.x, p.z, r, clearY);
  if (p.y <= floor) {
    const fall = p.vy;
    p.y = floor;
    p.vy = 0;
    p.ground = true;
    if (wasAir && fall < -5) ev?.('land', p);
    if (floor === 0 && world.G(p.x, p.z) === G.bounce && !p.down) {
      p.vy = PHYS.bounce; p.ground = false; p.rising = false; p.coy = 0;
      ev?.('bounce', p);
    }
  } else p.ground = p.y - floor < 0.001;
}
