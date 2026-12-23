// 所有数值都集中在这里：想调手感、改道具时长，改这个文件就够了。
// 浏览器（单机）和服务器（联网）共用同一份。

export const TICK_RATE = 60;
export const DT = 1 / TICK_RATE;

/** 生命用“半颗心”计数：3 颗心 = 6。弹弓打半颗心，刀和箭打一颗心。 */
export const MAX_HP = 6;

export const PHYS = {
  radius: 0.32,
  height: 1.15,
  speed: 5.4,
  accelGround: 62,
  accelAir: 30,
  accelIce: 8,
  gravity: 23,
  jump: 7.9, // 顶点约 1.35 格：能跳上 1 格高的砖块，也能跳过箭
  jumpWings: 11, // 顶点约 2.6 格：能跳上 2 格高的墙
  glideFall: 1.7,
  bounce: 12.8,
  coyote: 0.09,
  jumpBuffer: 0.12,
  stepUp: 0.18,
};

export const SWORD = {
  windup: 0.05,
  active: 0.21, // 有效挥砍时间
  cooldown: 0.4,
  comboWindow: 0.75,
  range: 1.75,
  arc: 2.4, // 弧度，约 137°
  damage: 2,
  knock: 8,
  parryWindow: 0.08, // 刀刚挥出、箭已到眼前（parryDist 以内）= 完美弹反，否则是普通斩断
  parryDist: 1.45,
  reachY: 0.95,
};

export const BOW = {
  chargeTime: 0.6,
  minSpeed: 11,
  maxSpeed: 21,
  gravity: 3.2,
  cooldown: 0.28,
  damage: 2,
  start: 5,
  max: 8,
  spawnY: 0.72,
};

export const SLING = {
  cooldown: 0.42,
  speed: 13.5,
  gravity: 7,
  damage: 1,
  life: 1.1,
};

export const BOMB = { radius: 2.7, fuse: 1.25, damage: 2, maxThrow: 8.5 };

export const TEAMPLAY = {
  touch: 1.25, // 多近算“碰到队友”
  healTime: 1.5, // 碰 1.5 秒回一颗心
  healCooldown: 5,
  healQuiet: 1.0, // 受伤后多久才能开始回血
  reviveTime: 2,
  thawTime: 0.5,
  downTime: 12,
};

export const STEALTH = { spotRange: 1.9, reveal: 1.1, cloakSpot: 2.1 };

export const GRASS_REGROW = 15;
export const CRATE_RESPAWN = 28;

/** 道具表。kind: now = 碰到立刻生效；held = 放进道具格，按键使用。 */
export const ITEMS = {
  heart: { name: '爱心', kind: 'now', w: 9, color: '#ff5d7a', desc: '恢复一颗心。' },
  arrows: { name: '箭束', kind: 'now', w: 12, color: '#f6c667', desc: '箭袋里多 3 支箭。' },
  speed: { name: '风火鞋', kind: 'now', w: 10, dur: 8, color: '#38d1ff', desc: '跑得飞快，持续 8 秒。' },
  armor: { name: '盔甲', kind: 'now', w: 9, color: '#b9c6d6', desc: '帮你挡住一次伤害，挡完就碎。' },
  wings: { name: '飞翼', kind: 'now', w: 8, dur: 14, color: '#ffffff', desc: '跳得更高，按住跳跃还能滑翔，能飞上两格高的墙。' },
  mallet: { name: '慢慢敲', kind: 'now', w: 7, dur: 9, color: '#c98b52', desc: '走路变慢！但是刀会变成大木槌，敲到谁谁就晕。' },
  lion: { name: '狮王变身', kind: 'now', w: 7, dur: 13, color: '#ff9f2e', desc: '刀剑范围大大增加。' },
  eagle: { name: '神鹰变身', kind: 'now', w: 7, dur: 13, color: '#7b8cff', desc: '弓箭射得更远，一次射出三支（只花一支）。' },
  dragon: { name: '小龙变身', kind: 'now', w: 7, dur: 13, color: '#4fd06a', desc: '弹弓变成火球：射得更远，落地还会爆开。' },
  cloak: { name: '隐身斗篷', kind: 'now', w: 6, dur: 7, color: '#a58bff', desc: '别人看不见你，出手才会现形。' },
  crown: { name: '颠倒王冠', kind: 'now', w: 3, dur: 13, color: '#ffd23f', desc: '最强道具：五连箭、超大刀、超快速度。但是上下左右全部颠倒！' },
  bomb: { name: '炸弹', kind: 'held', w: 11, uses: 2, color: '#4a4a5e', desc: '扔出去会爆炸，能炸开砖墙。小心别炸到自己。' },
  freeze: { name: '定身符', kind: 'held', w: 8, uses: 1, color: '#8fe9ff', desc: '打中的人会被冻住 2 秒，队友碰一下能提前解冻。' },
  fence: { name: '电网', kind: 'held', w: 7, uses: 1, color: '#ffe14d', desc: '在面前拉起一道电网，敌人碰到会被电麻。可以跳过去。' },
  banana: { name: '香蕉皮', kind: 'held', w: 8, uses: 2, color: '#ffe35c', desc: '丢在地上，踩到的人会滑倒。' },
  chick: { name: '变鸡魔法', kind: 'held', w: 6, uses: 1, color: '#fff2a8', desc: '把对手变成小鸡 3.5 秒，小鸡不能攻击。' },
  swap: { name: '换位魔法', kind: 'held', w: 5, uses: 1, color: '#ff7ad9', desc: '和最近的对手瞬间交换位置。' },
  magnet: { name: '吸箭磁铁', kind: 'held', w: 6, uses: 1, color: '#ff4d4d', desc: '把附近掉落的箭都吸回箭袋。' },
};
export const ITEM_IDS = Object.keys(ITEMS);
export const HELD_SLOTS = 2;

export const CROWN = { speed: 1.3, swordRange: 1.65, arrows: 5, bowSpeed: 1.35 };

export const CHARS = [
  { id: 'fox', name: '小狐狸', color: '#ff8b3d' },
  { id: 'panda', name: '熊猫', color: '#f4f4f4' },
  { id: 'bunny', name: '小兔', color: '#ffc4d8' },
  { id: 'frog', name: '青蛙', color: '#6fd65a' },
  { id: 'penguin', name: '企鹅', color: '#4f6bd6' },
  { id: 'dog', name: '柴犬', color: '#e8b36a' },
  { id: 'cat', name: '小猫', color: '#9aa0b5' },
  { id: 'dino', name: '小恐龙', color: '#35c2b0' },
];

export const TEAM_COLORS = ['#2f9bff', '#ff5a4d'];
export const TEAM_NAMES = ['蓝队', '红队'];
export const FFA_COLORS = ['#2f9bff', '#ff5a4d', '#37c75a', '#ffb81f', '#b066ff', '#ff6fc1', '#19c8c8', '#8a6a4a'];

export const MODES = {
  dojo: {
    name: '道场',
    desc: '倒下后 3 秒复活，限时内击倒次数最多的获胜。',
    ffa: true, time: 180, respawn: 3,
  },
  battle: {
    name: '淘汰赛',
    desc: '每人三颗心，倒下就出局。电圈会慢慢缩小，先赢两局获胜。',
    ffa: true, time: 110, wins: 2, ringStart: 45, ringTime: 45,
  },
  bomb: {
    name: '拆弹',
    desc: '进攻方去 A 点或 B 点装炸弹，防守方阻止或拆掉它。每局攻守互换，先赢三局。',
    ffa: false, time: 85, wins: 3, plant: 2.2, fuse: 32, defuse: 3.5, siteR: 2.2,
  },
  practice: {
    name: '练习场',
    desc: '所有道具随便试，稻草人不会还手。',
    ffa: true, time: 0, respawn: 2,
  },
};

export const DIFFS = {
  easy: { name: '简单', react: 0.5, aim: 0.3, parry: 0.08, hop: 0.12, think: 0.5, shot: 2.0, swing: 0.6, speed: 0.8, clumsy: 0.45 },
  normal: { name: '普通', react: 0.3, aim: 0.14, parry: 0.32, hop: 0.28, think: 0.32, shot: 1.2, swing: 0.25, speed: 0.93, clumsy: 0.18 },
  hard: { name: '困难', react: 0.16, aim: 0.05, parry: 0.65, hop: 0.45, think: 0.2, shot: 0.7, swing: 0.08, speed: 1, clumsy: 0.03 },
};

export const BOT_NAMES = ['豆豆', '团子', '麻薯', '可乐', '布丁', '芝麻', '年糕', '泡芙', '花卷', '栗子', '奶昔', '饺子', '土豆', '橘子'];

export const sameTeam = (a, b) => a.team === b.team;

export function mulberry32(a) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const angDiff = (a, b) => {
  let d = (a - b) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
};
