import { Sim, emptyInput } from '../shared/sim.js';

/** 开一局没有电脑的对战：p0、p1… 轮流分到两队，全部由测试直接摆位和按键。 */
export function match(opt = {}, n = 2) {
  const s = new Sim({ map: 'meadow', mode: 'dojo', seed: 7, ...opt });
  for (let i = 0; i < n; i++) s.addPlayer({ id: `p${i}`, name: `p${i}`, char: 'fox', team: i % 2 });
  s.start();
  run(s, 4.2); // 倒计时 + 开场无敌
  s.spots = [];
  s.picks = [];
  const P = s.players;
  s.log = [];
  P.forEach((p, i) => put(s, p, 3 + i * 4, 2.5));
  return { s, P };
}
/** 跑若干秒，把事件攒进 s.log；each 每帧调用一次 */
export function run(s, sec, each) {
  for (let i = 0, n = Math.round(sec * 60); i < n; i++) {
    each?.(i);
    s.step();
    s.log?.push(...s.events);
    s.events = [];
  }
}
/** 清出一块空地再把人放上去，免得被地图上的砖块干扰 */
export function put(s, p, x, z, yaw = 0) {
  Object.assign(p, { x, z, y: 0, vx: 0, vy: 0, vz: 0, ground: true, inv: 0 });
  press(p, { yaw });
}
export function arena(s) {
  const W = s.world;
  W.block.fill(0); W.height.fill(0); W.grass.fill(0); W.treeAt.fill(0); W.ground.fill(0);
  W.trees = []; W.fences = []; W.timers.clear();
  if (W.treeGrid) W.treeGrid.fill?.(null);
}
export const press = (p, o = {}) => { p.inp = { ...emptyInput(), yaw: p.inp?.yaw ?? 0, ...o }; };
export const saw = (s, e) => s.log.filter((q) => q.e === e);
