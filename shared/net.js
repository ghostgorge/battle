// 联网协议里双方共用的小工具
export const packInput = (i) => [
  i.seq, Math.round(i.mx * 100) / 100, Math.round(i.mz * 100) / 100, Math.round(i.yaw * 1000) / 1000, Math.round(i.dist * 10) / 10,
  (i.jump ? 1 : 0) | (i.slash ? 2 : 0) | (i.shoot ? 4 : 0) | (i.use ? 8 : 0) | (i.use2 ? 16 : 0), i.wep ? 1 : 0,
];
const num = (v, a, b) => (Number.isFinite(v) ? Math.max(a, Math.min(b, v)) : 0);
/** 服务器端解析，来自网络的数据一律检查并限幅 */
export function unpackInput(q) {
  if (!Array.isArray(q) || q.length !== 7 || !Number.isInteger(q[0]) || q[0] < 0) return null;
  const f = q[5] | 0;
  return {
    seq: q[0], mx: num(q[1], -1, 1), mz: num(q[2], -1, 1), yaw: num(q[3], -20, 20), dist: num(q[4], 0, 30),
    jump: !!(f & 1), slash: !!(f & 2), shoot: !!(f & 4), use: !!(f & 8), use2: !!(f & 16), wep: q[6] ? 1 : 0,
  };
}
